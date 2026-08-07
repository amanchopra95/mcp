import "dotenv/config"
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CreateMessageRequestSchema, Prompt, PromptMessage, Tool } from "@modelcontextprotocol/sdk/types.js";
import { confirm, input, select } from "@inquirer/prompts"
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, jsonSchema, ToolSet } from "ai";
import mcpServer from "../mcpServer.json";

console.log("OPENAI_API_KEY:", process.env.OPENAI_API_KEY);

const mcp = new Client({
    name: 'MCP Client',
    version: '1.0.0',
    description: 'A client for the Model Context Protocol',
}, { capabilities: {sampling: {}} });

const transport = new StdioClientTransport({
    command: 'node',
    args: mcpServer.servers,
    stderr: 'ignore'
})

const openai = createOpenAI({
    baseURL: process.env.OPENAI_API_URL,
    apiKey: process.env.OPENAI_API_KEY || '',
    headers: {
        authorization: ''
    }
})

// const model = ollama('qwen2.5-coder:7b');
const model = openai(process.env.MODEL_NAME!);

async function handleServerMessagePrompt(message: PromptMessage) {
    if (message.content.type !== 'text') return;

    const run = await confirm({
        message: `Would you like to run the prompt with the following content?\n\n${message.content.text}`,
        default: true
    })

    if (!run) return;

    const { text } = await generateText({
        model: model,
        prompt: message.content.text,
    });

    return text;
}

async function handleTool(tool: Tool) {
    const args: Record<string, string> = {};
    for (const [key, value] of Object.entries(tool.inputSchema.properties ?? {})) {
        args[key] = await input({
            message: `Enter value for ${key} (${(value as {type: string}).type}):`
        })
    }
    console.log("Calling tool with args:", args);
    const response = await mcp.callTool({
        name: tool.name,
        arguments: args
    })

    console.log("Tool response:", response);
}

async function handlePrompt(prompt: Prompt) {
    const args: Record<string, string> = {};

    for (const arg of prompt.arguments ?? []) {
        args[arg.name] = await input({
            message: `Enter value for ${arg.name}:`
        })
    }
    const response = await mcp.getPrompt({
        name: prompt.name,
        arguments: args
    })

    for (const message of response.messages) {
        const text = await handleServerMessagePrompt(message);
        if (text != null) console.log(text);
    }
}

async function handleResource(uri: string) {
    let finalUri = uri;
    const paramMatches = uri.match(/{([^}]+)}/g)

    if (paramMatches != null) {
        for (const paramMatch of paramMatches) {
            const paramName = paramMatch.replace("{", "").replace("}", "");
            const paramValue = await input({
                message: `Enter value for ${paramName}:`
            })
            finalUri = finalUri.replace(paramMatch, paramValue);
        }
    }

    console.log("Fetching resource with URI:", finalUri);
    const response = await mcp.readResource({
        uri: finalUri
    })
    console.log("Resource contents:", response.contents);
}

async function handleQuery(tools: Tool[]) {
    const query = await input({
        message: "Enter your query:"
    })


    const payload = tools.reduce((obj, tool) => ({
        ...obj,
        [tool.name]: {
            description: tool.description,
            inputSchema: jsonSchema(tool.inputSchema),
            execute: async (args: Record<string, any>) => {
                return await mcp.callTool({
                    name: tool.name,
                    arguments: args
                })
            }
        }
    }), {} as ToolSet)

    const { text, ...rest } = await generateText({
        model: model,
        prompt: query,
        tools: payload
    }) 

    console.log("Response:", text || JSON.stringify(rest || '') || "No text generated.");
}

async function main() {
    await mcp.connect(transport);

    const [
        {tools},
        // {prompts},
        {resources}, 
        {resourceTemplates}
    ] = await Promise.all([
        mcp.listTools(),
        // mcp.listPrompts(),
        mcp.listResources(),
        mcp.listResourceTemplates()
    ])
    .catch(err => {
        console.error("Failed to list capabilities from MCP server", err);
        process.exit(1);
    });

    const ping = await mcp.ping();
    console.log("Connected to MCP server:", ping);

    mcp.setRequestHandler(CreateMessageRequestSchema, async (request) => {
        console.log("Setting request handler for CreateMessageRequest");
        const texts: string[] = [];
        for (const message of request.params.messages) {
            const text = await handleServerMessagePrompt(message);
            if (text != null) texts.push(text);
        }

        return {
            role: "user",
            model: model,
            stopReason: "endTurn",
            content: {
                type: "text",
                text: texts.join("\n")
            }
        }
    });

    while(true) {
        const option = await select({
            message: "What would you like to do?",
            choices: [
                "Query", "Tools", "Prompts", "Resources"
            ]
        })

        switch(option) {
            case "Tools": 
                const toolName = await select({
                    message: "Select a tool",
                    choices: tools.map(tool => ({
                        name: tool.annotations?.title || tool.name,
                        value: tool.name,
                        description: tool.description
                    }))
                })
                const tool = tools.find(t => t.name === toolName);
                console.log("Selected tool:", toolName);
                if (!tool) break;
                await handleTool(tool);
                break;
            // case "Prompts":
            //     const promptName = await select({
            //         message: "Select a prompt",
            //         choices: prompts.map(prompt => ({
            //             name: prompt.name,
            //             value: prompt.name,
            //             description: prompt.description
            //         }))
            //     })

            //     const prompt = prompts.find(p => p.name === promptName);
            //     if (!prompt) { console.log("Prompt not found"); break; };

            //     await handlePrompt(prompt);
            //     break
            case "Resources":
                const resourceUri = await select({
                    message: "Select a resource", 
                    choices: [
                        ...resources.map(resource => ({
                            name: resource.name,
                            value: resource.uri,
                            description: resource.description
                        })),
                        ...resourceTemplates.map(template => ({
                            name: template.name,
                            value: template.uriTemplate,
                            description: template.description
                        }))
                    ]
                })

                const uri = resources.find(r => r.uri === resourceUri)?.uri ?? resourceTemplates.find(t => t.uriTemplate === resourceUri)?.uriTemplate;
                if (!uri) { console.log("Resource not found"); break; }
                await handleResource(uri);
                break
            case "Query":
                await handleQuery(tools);
                break
        }
    }
}

main();