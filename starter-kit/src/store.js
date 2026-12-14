/**
 * Where Brightwater keeps its side of the integration. This in-memory version is for local runs and
 * tests only: replace it with Brightwater's database. Every method is async so a real one drops in.
 *
 * Per customer, Brightwater stores: their participant_code (zerohash's id for them), their KYC status,
 * and their CLOB account (label and FIX tag 1 value). zerohash holds the balances; never cache them as truth.
 */
export function createMemoryStore() {
  const users = new Map();          // Brightwater user id -> { email, participantCode }
  const participants = new Map();   // participant_code -> { status, clobAccount }
  const seenNotifications = new Set();
  const part = (code) => participants.get(code) || participants.set(code, {}).get(code);

  return {
    async addUser(userId, email) { users.set(userId, { email, participantCode: null }); },
    async getUser(userId) { return users.get(userId) || null; },
    async linkParticipant(userId, participantCode) { users.get(userId).participantCode = participantCode; part(participantCode); },
    async setParticipantStatus(code, status) { part(code).status = status; },
    async getParticipant(code) { return participants.get(code) || null; },
    async setClobAccount(code, account) { part(code).clobAccount = account; },
    /** Returns false if this webhook notification was already handled (zerohash may deliver twice). */
    async firstTimeSeen(notificationId) {
      if (seenNotifications.has(notificationId)) return false;
      seenNotifications.add(notificationId);
      return true;
    },
  };
}
