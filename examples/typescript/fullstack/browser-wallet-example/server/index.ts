import { config } from "dotenv";
// import { Hono } from "hono";
// import { serve } from "@hono/node-server";
import cors from "cors";
// import { paymentMiddleware, Network, Resource } from "x402-hono";
import { v4 as uuidv4 } from "uuid";
import express from "express";
import { paymentMiddleware, Network, Resource } from "x402-express";
import { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { scValToNative } from "@stellar/stellar-sdk";
import { nativeToScVal } from "@stellar/stellar-sdk/no-axios";

config();

// Configuration from environment variables
const facilitatorUrl = process.env.FACILITATOR_URL as Resource || "https://x402.org/facilitator";
const payTo = process.env.ADDRESS as string;
const network = (process.env.NETWORK as Network) || "base-sepolia";
const port = parseInt(process.env.PORT || "3001");

if (!payTo) {
  console.error("❌ Please set your wallet ADDRESS in the .env file");
  process.exit(1);
}

const getRandomThing = (things: any[]): any => {
  const randomIndex = Math.floor(Math.random() * things.length);
  return things[randomIndex];
}

const app = express();

// Enable CORS for frontend
app.use("/*", cors({
  origin: ["http://localhost:5173", "http://localhost:3000"],
  credentials: true,
}));

// Simple in-memory storage for sessions (use Redis/DB in production)
interface Session {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  type: "24hour" | "onetime";
  used?: boolean;
}

const sessions = new Map<string, Session>();

// Configure x402 payment middleware with two payment options
// @ts-expect-error something weird with the handler types?
app.use(paymentMiddleware(
  payTo,
  {
    // 24-hour session access
    "POST /api/pay/session": {
      price: "$1.00",
      network,
    },
    // One-time access/payment
    "POST /api/pay/onetime": {
      price: "$0.10",
      network,
    },
    // what is the weather?
    "GET /api/premium/weather": {
      price: "$0.001",
      network,
    },
    // gimme a quote
    "GET /api/premium/quote": {
      price: "$0.013",
      network,
    },
    // show me the money
    "GET /api/premium/prices": {
      price: "$0.25",
      network,
    },
  },
  {
    url: facilitatorUrl,
  },
));

// Free endpoint - health check
app.get("/api/health", (req, res) => {
  res.send({
    status: "ok",
    message: "Server is running",
    config: {
      network,
      payTo,
      facilitator: facilitatorUrl,
    },
  });
});

// Free endpoint - get payment options
app.get("/api/payment-options", (req, res) => {
  res.send({
    options: [
      {
        name: "24-Hour Access",
        endpoint: "/api/pay/session",
        price: "$1.00",
        description: "Get a session ID for 24 hours of unlimited access",
      },
      {
        name: "One-Time Access",
        endpoint: "/api/pay/onetime",
        price: "$0.10",
        description: "Single use payment for immediate access",
      },
    ],
  });
});

// Free endpoint - get premium services
app.get("/api/premium-services", (req, res) => {
  res.send({
    services: [
      {
        name: "Get an Inspiring Quote",
        endpoint: "/api/premium/quote",
        price: "$0.013",
        description: "Get a random quote, because inspiration isn't free",
        buttonText: "Quote Me!",
      },
      {
        name: "Check the Weather",
        endpoint: "/api/premium/weather",
        price: "$0.001",
        description: "Get the weather report for less than a measly penny",
        buttonText: "Forecast",
        inputs: [{
          type: "number",
          placeholder: "Zip code",
        }],
      },
      {
        name: "Fetch On-Chain Prices",
        endpoint: "/api/premium/prices",
        price: "$0.25",
        description: "Get pricing from the Reflector oracle for popular Stellar tokens",
        buttonText: "Show me the Money",
      },
    ]
  })
})

// Paid endpoint - 24-hour session access ($1.00)
app.post("/api/pay/session", (req, res) => {
  const sessionId = uuidv4();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours

  const session: Session = {
    id: sessionId,
    createdAt: now,
    expiresAt,
    type: "24hour",
  };

  sessions.set(sessionId, session);

  res.send({
    success: true,
    sessionId,
    message: "24-hour access granted!",
    session: {
      id: sessionId,
      type: "24hour",
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      validFor: "24 hours",
    },
  });
});

// Paid endpoint - one-time access/payment ($0.10)
app.post("/api/pay/onetime", async (req, res) => {
  const sessionId = uuidv4();
  const now = new Date();

  const session: Session = {
    id: sessionId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + 5 * 60 * 1000), // 5 minutes to use
    type: "onetime",
    used: false,
  };

  sessions.set(sessionId, session);

  res.send({
    success: true,
    sessionId,
    message: "One-time access granted!",
    access: {
      id: sessionId,
      type: "onetime",
      createdAt: now.toISOString(),
      validFor: "5 minutes (single use)",
    },
  });
});

// Paid endpoint - get the current weather ($0.001)
app.get("/api/premium/weather", async (req, res) => {
  const zipCode = req.query.zipCode;

  if (!zipCode) {
    return res.status(400).send({ success: false, error: "Zip code missing" });
  }

  res.send({
    success: true,
    report: {
      weather: getRandomThing(["sunny", "cloudy", "rainy", "snowy"]),
      temperature: getRandomThing([70, 100, -12, 88, 30]),
      zip: zipCode,
    },
  })
})

// Paid endpoint - get a random quote ($0.01)
app.get("/api/premium/quote", async (req, res) => {
  const externalUrl = 'https://dummyjson.com/quotes/random';
  try {
    const response = await fetch(externalUrl);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    res.send({
      success: true,
      quote: data,
    })
  } catch (error) {
    console.error('Error fetching external data', error);
    return res.status(500).send( { success: false, error: "Problem retrieving quote" });
  }
})

// Paid endpoint - get pricing data from Reflector ($0.25)
app.get("/api/premium/prices", async (req, res) => {
  const prices = await Promise.all(
    Object.entries({
      xlm: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
      btcln: "CBHIQPUXLFLC5O44ZJVUTCL5LMZFLVGU5DEIGSYKBSAPFMOGTKOQEPFM",
      kale: "CB23WRDQWGSP6YPMY4UV5C4OW5CBTXKYN3XEATG7KJEZCXMJBYEHOUOV",
      eurc: "CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV",
    }).map(async ([symbol, address]) => {
      const tx = AssembledTransaction.build({
        contractId: "CALI2BYU2JE6WVRUFYTS6MSBNEHGJ35P4AVCZYF3B6QOE3QKOB2PLE6M",
        method: "lastprice",
        args: [
          nativeToScVal([
            nativeToScVal("Stellar", { type: "symbol" }),
            nativeToScVal(address, { type: "address" }),
          ])
        ],
        rpcUrl: "https://rpc.lightsail.network/",
        networkPassphrase: "Public Global Stellar Network ; September 2015",
        parseResultXdr: result => scValToNative(result),
      })
      return [
        symbol,
        await tx
          .then(({ result }) => ({
            price: result.price.toString() as string,
            timestamp: result.timestamp.toString() as string,
          }))
      ]
    })).then(Object.fromEntries)

  res.send({
    success: true,
    prices,
  })
})

// Free endpoint - validate session
app.get("/api/session/:sessionId", (req, res) => {
  const sessionId = req.params.sessionId;
  const session = sessions.get(sessionId);

  if (!session) {
    return res.status(404).send({ valid: false, error: "Session not found" });
  }

  const now = new Date();
  const isExpired = now > session.expiresAt;
  const isUsed = session.type === "onetime" && session.used;

  if (isExpired || isUsed) {
    res.send({
      valid: false,
      error: isExpired ? "Session expired" : "One-time access already used",
      session: {
        id: session.id,
        type: session.type,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        used: session.used,
      }
    });
  }

  // Mark one-time sessions as used
  if (session.type === "onetime") {
    session.used = true;
    sessions.set(sessionId, session);
  }

  res.send({
    valid: true,
    session: {
      id: session.id,
      type: session.type,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      remainingTime: session.expiresAt.getTime() - now.getTime(),
    },
  });
});

// Free endpoint - list active sessions (for demo purposes)
app.get("/api/sessions", (req, res) => {
  const activeSessions = Array.from(sessions.values())
    .filter(session => {
      const isExpired = new Date() > session.expiresAt;
      const isUsed = session.type === "onetime" && session.used;
      return !isExpired && !isUsed;
    })
    .map(session => ({
      id: session.id,
      type: session.type,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    }));

  res.send({ sessions: activeSessions });
});

console.log(`
🚀 x402 Payment Template Server
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💰 Accepting payments to: ${payTo}
🔗 Network: ${network}
🌐 Port: ${port}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📋 Payment Options:
   - 24-Hour Session: $1.00
   - One-Time Access: $0.10
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🛠️  This is a template! Customize it for your app.
📚 Learn more: https://x402.org
💬 Get help: https://discord.gg/invite/cdp
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`);

app.listen(port, () => {
  console.log(`Server listening at http://localhost:${port}`)
})
