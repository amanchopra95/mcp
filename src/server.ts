import "dotenv/config"
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import z from 'zod';
import fs from 'node:fs/promises';

const PATH_TO_DATA = process.env.PATH_TO_DATA || 'data/users.json';

const server = new McpServer({
    name: 'MCP Server',
    version: '1.0.0',
    description: 'A server for the Model Context Protocol',
    capabilities: {
        resources: {},
        tools: {},
        prompts: {},
    }
})

server.resource(
  "users",
  "users://all",
  {
    description: "Get all users data from the database",
    title: "Users",
    mimeType: "application/json",
  },
  async uri => {
    console.log("Fetching users data for URI:", uri.href);
    let users = [];
    try {
        const jsonUsers = await fs.readFile(PATH_TO_DATA, "utf-8");
        users = JSON.parse(jsonUsers);
    } catch (err) {
        console.error("Failed to read users.json", JSON.stringify(err));
    }

    return {
      contents: [
        {
          uri: uri.href,
          text: JSON.stringify(users),
          mimeType: "application/json",
        },
      ],
    }
  }
)

server.tool("create-user", "Create a new user in the database", {
    name: z.string().describe("The name of the user"),
    email: z.string().describe("The email of the user"),
    address: z.string().describe("The address of the user"),
    phone: z.string().describe("The phone number of the user")
}, {
    title: "Create User",
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true
}, async params => {
    try {
        const id = await createUser(params)
        return {
            content:[
                {
                    type: "text",
                    text: `User created with ID: ${id}`
                }
            ]
        }
    } catch(e) {
        console.log(e)
        return {content: [
            {type: "text", text: "Failed to create user"}
        ]}
    }
})

async function createUser(params: {name: string, email: string, address: string, phone: string}) {
    let users: {name: string, email: string, address: string, phone: string, id: number}[] = [];
    try {
        const jsonUsers = await fs.readFile(PATH_TO_DATA, "utf-8");
        users = JSON.parse(jsonUsers);
    } catch (err) {
        console.log("Failed to read users.json", JSON.stringify(err));
    }
    const id = users.length + 1;
    users.push({id, ...params});
    try {
        await fs.writeFile(PATH_TO_DATA, JSON.stringify(users, null, 2));
    } catch (err) {
        console.error("Failed to write users.json", JSON.stringify(err));
    }
    return id;
}

async function main() {
    const transport = new StdioServerTransport()
    await server.connect(transport);
}

main()