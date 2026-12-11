export const CALL_ANALYTICS_TEAM_TOOLTIPS = {
  totalCalls: "All support calls in the selected period, inbound plus outbound.",
  inboundCalls: "Calls customers made to our support lines.",
  inboundAnswered:
    "Inbound calls where an agent picked up and spoke to the customer.",
  outboundCalls: "Calls our agents made to customers, including callbacks.",
  ivrDrops:
    "Customer hung up in the IVR menu before reaching an agent (rang 5s or more). No agent owns it, but it still needs a callback.",
  missedCalls:
    "A call rang an agent and was not picked up. Counted once per customer per day, even if they called several times. Owned by the agent it rang.",
  outsideShift:
    "Calls that came in when support was closed (before 9 AM, after 9 PM IST, or on Sundays). They need a callback next shift.",
  openCallbacks:
    "Missed, IVR drop, and outside-shift calls still waiting for a connected call (inbound answered or outbound). One per customer. Uses your selected date range. Closes automatically when the customer is reached on a later call. The Callbacks tab uses the same rules for the last 24 hours only.",
  callbacksDone:
    "Callbacks closed by an agent calling the customer, either reaching them or trying twice the same day.",
  customerReconnected:
    "The customer called us again and spoke to an agent for 20s or more, so the callback closed. Not counted as a callback done.",
  inboundAnswerRate:
    "Answered calls divided by answered plus missed calls. IVR drops and outside-shift calls are not included. Higher is better.",
  outboundAnswerRate: "Share of outbound calls the customer picked up.",
  avgTimeToCallback:
    "Average time from the missed call to the callback that closed it. Lower is better.",
  avgTalkTime:
    "Average conversation length on answered calls. Ringing and IVR time are not included.",
  shortCalls:
    "Answered inbound calls under 30s where the agent hung up. Needs the daily CSV upload.",
  missedClosedByTeammate: "Missed calls of this agent that another agent called back.",
} as const;

export const CALL_ANALYTICS_TABLE_TOOLTIPS = {
  exotelStatus: "Live status from Exotel (Available, On a call, Offline).",
  openCb:
    "Open callbacks attributed to this agent in the selected date range (assignee first, else miss owner). One per customer; same rules as the team Still open card.",
  assignedToday:
    "Supervisor or auto-assign events logged today (IST) for this agent, from assignment history. Not the same as open callback count.",
  slaPct: "Share of assigned callbacks done within 30 minutes of assignment.",
  slaMisses: "Assigned callbacks not attempted within 30 minutes, then moved to someone else.",
  returned:
    "Callbacks assigned to this agent that were returned to the open queue (not closed) — for example before going offline or declining the assignment.",
  customerCalledBack:
    "Same as Returned — the agent released the assignment back to the queue without closing it via an outbound callback.",
  cbDone: "Callbacks this agent closed by calling the customer.",
  ringDuration: "How long the phone rang or the call sat in queue. Not talk time.",
  ageOpenCallbacks: "Time since the customer's call.",
  slaOpenCallbacks:
    "Time left, or overdue, for the assigned agent to call back (30 min from assignment).",
} as const;

export const CALL_ANALYTICS_GUIDE = `How a call flows
1. A customer calls. If an agent picks up and talks, it is Answered.
2. If it rings an agent who does not pick up, it is a Missed call, owned by that agent.
3. If the customer hangs up in the IVR before reaching anyone, it is an IVR drop, with no owner.
4. If it comes in outside 9 AM to 9 PM IST, it is Outside shift.
5. All three become an Open callback until closed. Several calls from the same customer count as one.
How a callback gets assigned
- Your own missed call comes to you first if you are online.
- Otherwise it goes to an online agent with fewer callbacks today (max 10 open each).
- If not attempted within 30 minutes, it moves to another agent.
How a callback gets closed
- Callback done: an agent calls back and reaches the customer, or tries twice that day.
- Resolved by customer call-back: the customer calls again and talks to an agent for 20s or more. Closes the callback, but no one gets callback credit.
- Missed closed by teammate: someone other than the owner made the callback.`;