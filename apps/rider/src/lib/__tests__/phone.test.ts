import { formatLocal, phoneProblem, toE164 } from "../phone";

describe("Namibian mobile numbers", () => {
  it.each([
    ["81 234 5678", "+264812345678"],
    ["0812345678", "+264812345678"],
    ["+264 85 123 4567", "+264851234567"],
    ["264851234567", "+264851234567"],
    ["(081) 234-5678", "+264812345678"],
  ])("reads %s as %s", (input, expected) => {
    expect(phoneProblem(input)).toBeNull();
    expect(toE164(input)).toBe(expected);
  });

  it.each([
    ["", "Enter your phone number"],
    ["81 234", "Enter all 9 digits, like 81 234 5678"],
    ["61 234 5678", "Enter a mobile number, like 81 234 5678"],
    ["81 234 5678 9", "That's too many digits for a Namibian number"],
  ])("explains what's wrong with %j", (input, problem) => {
    expect(phoneProblem(input)).toBe(problem);
  });

  it("shows numbers the way people write them", () => {
    expect(formatLocal("+264812345678")).toBe("81 234 5678");
    expect(formatLocal("0812")).toBe("81 2");
    expect(formatLocal("812345")).toBe("81 234 5");
  });
});
