/**
 * Run: npx tsx src/lib/freshdesk-ticket.test.ts
 */
import assert from "node:assert/strict";
import { freshdeskTicketUrl, normalizeFreshdeskTicketNumber } from "./freshdesk-ticket.js";

assert.equal(normalizeFreshdeskTicketNumber("730"), "730");
assert.equal(normalizeFreshdeskTicketNumber("#730"), "730");
assert.equal(normalizeFreshdeskTicketNumber("Ticket 12345"), "12345");
assert.equal(freshdeskTicketUrl("730"), "https://koinx.freshdesk.com/a/tickets/730");

console.log("freshdesk-ticket.test.ts ok");