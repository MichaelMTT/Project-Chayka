# CPU club finances decision (#171)

**Decision at 9378c123.** Defer detailed CPU ownership budgets, cash ledgers, ticket pricing and market-size penalties. Keep player cap rules and trade legality unchanged. Keep owner goals hockey-only and business controls optional. A club’s presumed wealth gives no reason to discount its players, force sales or change draft value.

## Evidence

- [League and Office](../../src/renderer/sim/franchise/types.mts) hold one optional office for the controlled club. [Staff authority](../../src/renderer/sim/franchise/office.mts) protects existing commitments and separates hockey rewards from cash available to spend. There is no equivalent observed cash history for each CPU club.
- [Staff hiring](../../src/renderer/sim/franchise/staffMarket.mts) checks the user’s proposed payroll against staffBudget. CPU hiring in staffDay and fill considers vacancies, estimated quality and willingness, with a fallback hire. CPU renewals run in staffYears. Staff salaries alone cannot establish an owner’s spending limit.
- [Trade evaluation](../../src/renderer/sim/franchise/market.mts) already considers competitive direction, rentals and projected lineup costs in directionCost under eligible rules. Another penalty based on assumed finances could count payroll pressure twice.

## Optional future pilot

No pilot is implemented or approved here. If staffing realism warrants a separate experiment, let an explicitly modeled cost-conscious owner favor a cheaper willing candidate for a vacant post when staff estimates are comparable. Keep the existing fallback, signed contracts and clear quality upgrades. Do not infer owner resources from club location or the user’s office.

Before adoption, pair identical seeded vacancies and candidate pools, changing only that preference. Demonstrate an explainable cheaper hire in a close case, unchanged choices for a clear upgrade or sole willing candidate, and no additional unfilled posts. Verify repeatability across reload, unchanged player cap and identical responses to fixed trade offers on matched rosters. Changing ticket settings alone must leave those decisions, owner trust and hockey rewards unchanged.

Checked the linked source paths and whitespace. This decision adds no runtime behavior. CPU budget parity remains outside the implemented scope.
