export function parseMoneyToMinorUnits(value: string) {
  const input=value.trim();
  if(input.includes(",")&&!/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(input))throw new Error("Enter a valid amount with correctly grouped thousands.");
  const trimmed = input.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) throw new Error("Enter a valid amount with up to two decimal places.");
  const [whole, cents = ""] = trimmed.split(".");
  const minor=Number.parseInt(whole, 10) * 100 + Number.parseInt(cents.padEnd(2, "0") || "0", 10);
  if(!Number.isSafeInteger(minor))throw new Error("Enter an amount within the supported range.");
  return minor;
}
