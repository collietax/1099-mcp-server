const SSN = /\b\d{3}-\d{2}-\d{4}\b/;
const COLUMNS = ["payee", "amount", "date", "type", "method", "classification", "federal_tax_withheld"];

function table(text) {
  const rows = [];
  let row = [], cell = "", quoted = false, line = 1, start = 1;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim())) rows.push({ line: start, cells: row });
    row = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\n") line++;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { endRow(); start = line; }
    else if (c !== "\r") cell += c;
  }
  if (quoted) throw new Error(`CSV line ${start}: a quote is not closed.`);
  endRow();
  return rows;
}

function amount(text, line, name) {
  const plain = text.trim().replace(/[$,\s]/g, "");
  const value = /^\(.+\)$/.test(plain) ? `-${plain.slice(1, -1)}` : plain;
  if (!/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(value)) throw new Error(`CSV line ${line}: ${name} "${text.trim()}" is not a number.`);
  return Number(value);
}

export function parsePayments(text) {
  const [head, ...body] = table(text.replace(/^\uFEFF/, ""));
  const names = (head?.cells ?? []).map((c) => c.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const secret = names.find((n) => /^(ssn|tin|ein|itin|social_security.*|tax_id.*)$/.test(n));
  if (secret) throw new Error(`Take the "${secret}" column out of the CSV. This tool never needs a taxpayer number.`);
  for (const needed of ["payee", "amount"]) if (!names.includes(needed)) throw new Error(`The CSV needs a "${needed}" column. It has: ${names.join(", ") || "none"}.`);
  return body.map(({ line, cells }) => {
    if (cells.some((c) => SSN.test(c))) throw new Error(`CSV line ${line} holds what looks like a Social Security number. Take it out: this tool never needs one.`);
    const raw = Object.fromEntries(COLUMNS.filter((c) => names.includes(c)).map((c) => [c, (cells[names.indexOf(c)] ?? "").trim()]));
    const payment = { payee: raw.payee, amount: amount(raw.amount, line, "amount"), type: raw.type || "services", method: raw.method || "unknown", classification: raw.classification || "unknown" };
    if (raw.date) payment.date = raw.date;
    if (raw.federal_tax_withheld) payment.federal_tax_withheld = amount(raw.federal_tax_withheld, line, "federal_tax_withheld");
    return payment;
  });
}
