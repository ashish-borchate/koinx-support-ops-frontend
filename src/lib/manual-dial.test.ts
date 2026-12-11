/**
 * Run: npx tsx src/lib/manual-dial.test.ts
 */
import assert from "node:assert/strict";
import {
  buildOutboundDialBody,
  canShowManualDialer,
  isValidCustomerPhoneInput,
  manualDialBlockReason,
  maskPhoneForDialToast,
  parseCustomerPhoneInput,
  resolveStoredCallerId,
} from "./manual-dial.js";

// Agent / senior agent visibility
{
  assert.equal(
    canShowManualDialer({ roleKey: "agent", readOnly: false, hasCallAnalyticsAccess: true }),
    true,
  );
  assert.equal(
    canShowManualDialer({ roleKey: "senior_agent", readOnly: false, hasCallAnalyticsAccess: true }),
    true,
  );
  assert.equal(
    canShowManualDialer({ roleKey: "supervisor", readOnly: false, hasCallAnalyticsAccess: true }),
    false,
  );
  assert.equal(
    canShowManualDialer({ roleKey: "agent", readOnly: true, hasCallAnalyticsAccess: true }),
    false,
  );
  assert.equal(
    canShowManualDialer({
      roleKey: "admin",
      readOnly: false,
      hasCallAnalyticsAccess: true,
      hasMappedExotelPhone: true,
    }),
    true,
  );
  assert.equal(
    canShowManualDialer({
      roleKey: "admin",
      readOnly: false,
      hasCallAnalyticsAccess: true,
      hasMappedExotelPhone: false,
    }),
    false,
  );
}

// Phone validation
{
  assert.deepEqual(parseCustomerPhoneInput("9876543210"), { ok: true, digits: "9876543210" });
  assert.deepEqual(parseCustomerPhoneInput("+91 98765 43210"), { ok: true, digits: "9876543210" });
  assert.equal(isValidCustomerPhoneInput("12345"), false);
}

// Offline / on-call guards
{
  assert.equal(manualDialBlockReason({ exotelDeviceOn: false, exotelPresenceState: "available" }), "offline");
  assert.equal(manualDialBlockReason({ exotelDeviceOn: true, exotelPresenceState: "on_call" }), "on_call");
  assert.equal(manualDialBlockReason({ exotelDeviceOn: true, exotelPresenceState: "available" }), null);
}

// Outbound dial body
{
  const body = buildOutboundDialBody("+919876543210", "08047285672");
  assert.equal(body.to, "9876543210");
  assert.equal(body.callerId, "08047285672");
}

// Caller ID memory
{
  const opts = [{ phone: "08068507873" }, { phone: "08047285672" }];
  assert.equal(resolveStoredCallerId("08047285672", opts, "08068507873"), "08047285672");
  assert.equal(resolveStoredCallerId("bad", opts, "08068507873"), "08068507873");
}

// Toast mask
assert.equal(maskPhoneForDialToast("9876543210"), "98xxxxxx");

console.log("manual-dial.test.ts: ok");