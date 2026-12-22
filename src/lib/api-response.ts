import { NextResponse } from 'next/server';

/** Response used when the MongoDB connection cannot be established. */
export function dbUnavailableResponse() {
  return NextResponse.json(
    {
      success: false,
      error: 'Database temporarily unavailable. Please try again shortly.',
      code: 'DB_UNAVAILABLE',
    },
    { status: 503 },
  );
}