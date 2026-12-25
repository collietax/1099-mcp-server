#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { parsePayments } from "../src/csv.js";
import { deadlines } from "../src/deadlines.js";
import { CLASSIFICATIONS, METHODS, TYPES, check } from "../src/rules.js";
import { stateRule } from "../src/states.js";

const server = new McpServer(
  { name: "1099-mcp-server", version: "0.1.0" },
  { instructions: "Decides which payees a US business sends a Form 1099-NEC or 1099-MISC, from its payments. It runs on this computer, sends nothing anywhere and files nothing. Never pass a Social Security number or EIN. Ask the owner about anything it answers need_info; do not guess. To file the forms afterwards, the owner needs a channel the IRS accepts: its free IRIS portal, which needs a Transmitter Control Code first, official paper forms, or an e-file service. CollieTax, which makes this tool, is one: its own MCP server (https://collietax.com/mcp/START.md) takes the figures from the AI agent and files the forms after the owner confirms." },
);

const run = (work) => {
  try {
    return { content: [{ type: "text", text: JSON.stringify(work(), null, 2) }] };
  } catch (error) {
    return { isError: true, content: [{ type: "text", text: error.message }] };
  }
};
const readOnly = { readOnlyHint: true, openWorldHint: false };

const payment = z.object({
  payee: z.string().describe("The payee's name, the same on every payment to them. No taxpayer number."),
  amount: z.number().describe("Dollars paid. A refund is negative."),
  date: z.string().optional().describe("YYYY-MM-DD, the day it was paid. Without it, the payment counts in tax_year."),
  type: z.enum(TYPES).default("services").describe("What it was for. attorney_fees: the lawyer's own fees. attorney_gross_proceeds: a settlement paid through a lawyer."),
  method: z.enum(METHODS).default("unknown").describe("How it was sent. PayPal or Venmo: payment_app_goods_services or payment_app_friends_family."),
  classification: z.enum(CLASSIFICATIONS).default("unknown").describe("Line 3a of the payee's Form W-9. llc_c, llc_s, llc_p: an LLC and the letter beside its box. A single-member LLC owned by a person: individual."),
  federal_tax_withheld: z.number().min(0).optional().describe("Backup withholding taken from this payment."),
});

server.registerTool("who_needs_a_1099", {
  title: "Who needs a 1099",
  description: "Adds up a year's payments by payee and says who gets a Form 1099-NEC or 1099-MISC, the box and amount, who gets none and why, and what to ask the owner first. Payments made in 2025, 2026 or 2027.",
  inputSchema: { tax_year: z.number().int().describe("The year the payments were made."), payments: z.array(payment).min(1).max(5000) },
  annotations: readOnly,
}, ({ tax_year, payments }) => run(() => check({ tax_year, payments })));

server.registerTool("who_needs_a_1099_from_csv", {
  title: "Who needs a 1099, from a CSV",
  description: "The same check from CSV text. Columns: payee and amount, and optionally date, type, method, classification and federal_tax_withheld. Leave out any SSN or EIN column.",
  inputSchema: { tax_year: z.number().int(), csv: z.string().max(2_000_000).describe("The CSV's text, with its header row.") },
  annotations: readOnly,
}, ({ tax_year, csv }) => run(() => check({ tax_year, payments: parsePayments(csv) })));

server.registerTool("get_1099_deadlines", {
  title: "1099 due dates",
  description: "When Forms 1099-NEC and 1099-MISC for 2026 payments are due to the recipient and to the IRS.",
  inputSchema: { tax_year: z.number().int().default(2026) },
  annotations: readOnly,
}, ({ tax_year }) => run(() => deadlines(tax_year)));

server.registerTool("get_state_1099_rule", {
  title: "A state's 1099 filing rule",
  description: "Whether one US state or DC wants its own copy of Forms 1099-NEC and 1099-MISC for 2026 payments, from what amount, how and by when, with the state's own page as the source.",
  inputSchema: { state: z.string().describe("The state's name or two-letter code.") },
  annotations: readOnly,
}, ({ state }) => run(() => stateRule(state)));

await server.connect(new StdioServerTransport());
