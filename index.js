const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Sample CRM tools - customize theo nhu cầu của bạn
const tools = [
  {
    name: "get_customers",
    description: "Get list of customers from CRM system",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Number of customers to return (default: 10)",
          default: 10
        },
        search: {
          type: "string",
          description: "Search term for customer name or email"
        }
      }
    }
  },
  {
    name: "create_customer",
    description: "Create a new customer in CRM",
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Customer name"
        },
        email: {
          type: "string",
          description: "Customer email address"
        },
        phone: {
          type: "string",
          description: "Customer phone number"
        },
        company: {
          type: "string",
          description: "Customer company name"
        }
      },
      required: ["name", "email"]
    }
  },
  {
    name: "update_customer",
    description: "Update existing customer information",
    inputSchema: {
      type: "object",
      properties: {
        customerId: {
          type: "string",
          description: "Customer ID to update"
        },
        name: {
          type: "string",
          description: "New customer name"
        },
        email: {
          type: "string",
          description: "New email address"
        },
        phone: {
          type: "string",
          description: "New phone number"
        },
        status: {
          type: "string",
          enum: ["active", "inactive", "pending"],
          description: "Customer status"
        }
      },
      required: ["customerId"]
    }
  },
  {
    name: "get_deals",
    description: "Get deals/opportunities from CRM",
    inputSchema: {
      type: "object",
      properties: {
        customerId: {
          type: "string",
          description: "Filter by customer ID"
        },
        status: {
          type: "string",
          enum: ["open", "won", "lost", "pending"],
          description: "Deal status filter"
        },
        limit: {
          type: "number",
          description: "Number of deals to return",
          default: 10
        }
      }
    }
  }
];

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'MCP Server CRM is running',
    timestamp: new Date().toISOString(),
    endpoints: ['/sse', '/mcp', '/health']
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', uptime: process.uptime() });
});

// SSE endpoint cho MCP connection
app.get('/sse', (req, res) => {
  console.log('SSE connection established');
  
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Cache-Control',
  });
  res.flushHeaders();

  // Send initialization message
  const initMessage = {
    jsonrpc: "2.0",
    method: "notifications/initialized",
    params: {
      protocolVersion: "2024-11-05",
      capabilities: {
        tools: {},
        resources: {},
        prompts: {}
      },
      serverInfo: {
        name: "crm-mcp-server",
        version: "1.0.0"
      }
    }
  };
  
  res.write(`data: ${JSON.stringify(initMessage)}\n\n`);

  // Keep-alive ping every 30 seconds
  const pingInterval = setInterval(() => {
    res.write(`: ping ${Date.now()}\n\n`);
  }, 30000);

  // Send tools list periodically (some clients expect this)
  const toolsInterval = setInterval(() => {
    const toolsMessage = {
      jsonrpc: "2.0",
      method: "notifications/tools/list_changed",
      params: {}
    };
    res.write(`data: ${JSON.stringify(toolsMessage)}\n\n`);
  }, 60000);

  // Cleanup on disconnect
  req.on('close', () => {
    console.log('SSE connection closed');
    clearInterval(pingInterval);
    clearInterval(toolsInterval);
  });

  req.on('error', (err) => {
    console.error('SSE error:', err);
    clearInterval(pingInterval);
    clearInterval(toolsInterval);
  });
});

// MCP JSON-RPC endpoint
app.post('/mcp', (req, res) => {
  const { jsonrpc, method, id, params } = req.body;

  console.log('MCP Request:', { method, params });

  // Validate JSON-RPC format
  if (jsonrpc !== "2.0") {
    return res.status(400).json({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32600,
        message: "Invalid Request"
      }
    });
  }

  try {
    switch (method) {
      case 'initialize':
        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2024-11-05",
            capabilities: {
              tools: {},
              resources: {},
              prompts: {}
            },
            serverInfo: {
              name: "crm-mcp-server",
              version: "1.0.0"
            }
          }
        });
        break;

      case 'tools/list':
        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            tools: tools
          }
        });
        break;

      case 'tools/call':
        const { name, arguments: args } = params;
        const result = handleToolCall(name, args);
        
        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(result, null, 2)
              }
            ]
          }
        });
        break;

      default:
        res.status(404).json({
          jsonrpc: "2.0",
          id,
          error: {
            code: -32601,
            message: "Method not found"
          }
        });
    }
  } catch (error) {
    console.error('Error handling request:', error);
    res.status(500).json({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32603,
        message: "Internal error",
        data: error.message
      }
    });
  }
});

// Handle tool execution - customize logic here
function handleToolCall(toolName, args) {
  console.log(`Executing tool: ${toolName} with args:`, args);

  switch (toolName) {
    case 'get_customers':
      return {
        success: true,
        data: [
          {
            id: "1",
            name: "Nguyễn Văn A",
            email: "nguyenvana@example.com",
            phone: "+84123456789",
            company: "ABC Corp",
            status: "active",
            created_at: "2024-01-15"
          },
          {
            id: "2", 
            name: "Trần Thị B",
            email: "tranthib@example.com",
            phone: "+84987654321",
            company: "XYZ Ltd",
            status: "active",
            created_at: "2024-02-20"
          }
        ].slice(0, args?.limit || 10)
      };

    case 'create_customer':
      return {
        success: true,
        message: "Customer created successfully",
        customer: {
          id: `cust_${Date.now()}`,
          ...args,
          status: "active",
          created_at: new Date().toISOString()
        }
      };

    case 'update_customer':
      return {
        success: true,
        message: `Customer ${args.customerId} updated successfully`,
        customer: {
          id: args.customerId,
          ...args,
          updated_at: new Date().toISOString()
        }
      };

    case 'get_deals':
      return {
        success: true,
        data: [
          {
            id: "deal_1",
            title: "Website Development Project",
            customer_id: args?.customerId || "1",
            amount: 15000000,
            currency: "VND",
            status: "open",
            created_at: "2024-08-01"
          },
          {
            id: "deal_2",
            title: "Mobile App Development",
            customer_id: args?.customerId || "2", 
            amount: 25000000,
            currency: "VND",
            status: "pending",
            created_at: "2024-08-10"
          }
        ].filter(deal => !args?.customerId || deal.customer_id === args.customerId)
         .filter(deal => !args?.status || deal.status === args.status)
         .slice(0, args?.limit || 10)
      };

    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: err.message
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 MCP Server running on port ${PORT}`);
  console.log(`📡 SSE endpoint: http://localhost:${PORT}/sse`);
  console.log(`🔧 MCP endpoint: http://localhost:${PORT}/mcp`);
  console.log(`❤️  Health check: http://localhost:${PORT}/health`);
});