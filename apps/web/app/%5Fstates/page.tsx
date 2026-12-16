import { notFound } from "next/navigation";
import { States } from "./States";

export default function StatesPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <States />;
}
