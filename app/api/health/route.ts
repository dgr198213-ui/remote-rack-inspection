import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    status: "ok",
    service: "remote-rack-inspection",
    version: "0.2.0",
    mode: "local-demo"
  });
}