export function formDataToRecord(formData: FormData): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    const values = formData
      .getAll(key)
      .filter((value): value is string => typeof value === "string");
    if (values.length > 1) {
      record[key] = values;
    } else {
      record[key] = values[0] ?? "";
    }
  }
  return record;
}
