import { rmstu } from "@/data/rmstu";
import CalculatorClient from "./CalculatorClient";

export function generateStaticParams() {
  return Object.keys(rmstu).map((dept) => ({ dept }));
}

export default async function CalculatorPage({
  params,
}: {
  params: Promise<{ dept: string }>;
}) {
  const { dept } = await params;
  return <CalculatorClient dept={dept} />;
}
