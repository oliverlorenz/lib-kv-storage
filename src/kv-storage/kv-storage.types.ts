export type UpdateModifier<Value> = (currentValue: Value) => Value | Promise<Value>;

export type AppendableValue = string | readonly unknown[];
