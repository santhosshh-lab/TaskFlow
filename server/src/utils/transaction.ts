import mongoose, { type ClientSession } from 'mongoose';

/**
 * Runs a callback inside a MongoDB transaction when supported (e.g., MongoDB Atlas replica set).
 * Falls back to executing without a transaction on standalone MongoDB instances, while our
 * approval engine still enforces atomic conditional findOneAndUpdate guards to prevent races.
 */
export async function withOptionalTransaction<T>(
  work: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  let session: ClientSession | null = null;
  try {
    session = await mongoose.startSession();
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const isTxnUnsupported =
      message.includes('Transaction numbers are only allowed on a replica set member or mongos') ||
      message.includes('Sessions are not supported') ||
      message.includes('does not support retryable writes');

    if (isTxnUnsupported) {
      return work(null);
    }
    throw err;
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
