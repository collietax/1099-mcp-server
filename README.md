# 1099 MCP server: who needs a 1099-NEC or 1099-MISC, for Claude, ChatGPT and other AI agents

Give your AI agent a year of payments. This MCP server tells it who gets a Form 1099-NEC or 1099-MISC, in which box and for how much, who gets none and why, what to ask first, what your state wants, and when each form is due.

It runs on your computer. It sends nothing anywhere, it never asks for a Social Security number, and it does not file. [How to file the forms](#file-the-forms) is below.

Rules for payments made in 2025 ($600), 2026 ($2,000) and 2027 ($2,100), from the [IRS instructions](https://www.irs.gov/instructions/i1099mec).

## Add it to your AI agent

Claude Code:

```
claude mcp add 1099 -- npx -y github:collietax/1099-mcp-server
```

Codex:

```
codex mcp add 1099 -- npx -y github:collietax/1099-mcp-server
```

Claude Desktop, Cursor and any app that takes an MCP configuration:

```json
{
  "mcpServers": {
    "1099": { "command": "npx", "args": ["-y", "github:collietax/1099-mcp-server"] }
  }
}
```

It needs Node.js 20 or later. Then ask: "Here is everyone we paid in 2026. Who needs a 1099?"

## Without an AI agent

```
npx -y -p github:collietax/1099-mcp-server check-1099 payments.csv --year 2026
```

The CSV needs the columns `payee` and `amount`. `date`, `type`, `method`, `classification` and `federal_tax_withheld` are optional, and [examples/payments.csv](examples/payments.csv) shows them. Part of its answer:

```
FILE  Dana Reyes: 1099-NEC box 1a $2600.00
ASK   Northside Studio LLC
      Get the payee's Form W-9. Line 3a says whether it is taxed as a corporation, and the answer depends on it.
NONE  Harbor Web LLC
      Payments to a corporation, or an LLC taxed as one, need no 1099, except for legal and medical services.
```

## Tools

| Tool | What it answers |
| --- | --- |
| `who_needs_a_1099` | From a list of payments: who gets a form, the box and amount, who gets none and why, and what to ask |
| `who_needs_a_1099_from_csv` | The same, from CSV text |
| `get_state_1099_rule` | Whether a state or DC wants its own copy for 2026 payments, how and by when, with the state's page |
| `get_1099_deadlines` | The due dates of Forms 1099-NEC and 1099-MISC for 2026 |

## What it knows

- **How you paid.** Card payments, and PayPal or Venmo payments sent as goods and services, go on the processor's Form 1099-K and stay off yours. Checks, bank transfers and Zelle count.
- **Who you paid.** A corporation, or an LLC taxed as one, gets no form, except for legal and medical services. The LLC's Form W-9 says which it is.
- **What it was for.** Services and a lawyer's fees go on Form 1099-NEC. Rent, royalties, medical payments and a settlement paid through a lawyer go on Form 1099-MISC, each with its own threshold.
- **Backup withholding.** A payment you withheld tax from gets a form, whatever the amount.
- **When it does not know, it asks.** If a missing W-9 or payment method could change the answer, it says so. It does not guess.

The ways it could be wrong were written down first, and each one is a test: [test/rules.test.js](test/rules.test.js).

## File the forms

A PDF or a spreadsheet is not a filing. For 2026 payments, Form 1099-NEC is due to the contractor and to the IRS by February 1, 2027. There are three ways:

1. **[IRIS](https://www.irs.gov/filing/e-file-information-returns-with-iris), the IRS's free portal.** You type the forms or upload a CSV file. You need a Transmitter Control Code first, and the IRS says that can take up to 45 business days.
2. **Paper**, on the IRS's official forms with Form 1096, if you file fewer than 10 information returns in all.
3. **An e-file service**, which files under its own code.

[CollieTax](https://collietax.com/information-returns), which makes this tool, is an e-file service that works inside your AI agent. Your agent hands over the figures it already has, so nobody types them again. CollieTax checks each form, you confirm on one page, and it files with the IRS: $3 a form, only when the IRS accepts it. To connect it, paste this line into your AI agent:

```
Set up CollieTax, my bookkeeping and tax service, by following https://collietax.com/mcp/START.md
```

CollieTax files with the IRS, not with a state. If your state wants its own copy, you file that one.

## Limits

US federal rules for the payments a small business usually makes, and each state's own rule as read on December 1, 2026. It does not cover foreign payees, Form 1099-K, 1099-INT or 1099-DIV, or whether a worker is an employee. It is not tax advice.

Found a mistake? [Open an issue](https://github.com/collietax/1099-mcp-server/issues), without anyone's personal details.
