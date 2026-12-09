# Refund Issuance Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `refund cap`, `ledger balance`, `paying card` |

# Summary

- **What it does:** gives a customer money back on a charge and records it in the ledger.
- **Entrypoints:**
  - `apply_refund`: Takes a refund request for a charge, records it in the ledger and sends it to the card.

# Entrypoints

## 1. [`apply_refund`](https://github.com/example/refunds/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/src/ledger.rs#L88-L101)

- **Description:** Takes a refund request for a charge, records it in the ledger and sends it to the card.

### Formal Spec

<details>
<summary>Formal spec</summary>

[verified/verus/src/ledger.rs:12-27](https://github.com/example/refunds/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/verified/verus/src/ledger.rs#L12-L27)

```rust
pub fn apply_refund(ledger: &mut Ledger, charge: ChargeId, amount_cents: i64) -> (r: Result<RefundId, RefundError>)
    requires
        amount_cents >= 0,
    ensures
        // A refund never takes the total past the original charge.
        r is Ok ==> ledger.refunded(charge) == old(ledger).refunded(charge) + amount_cents
            && ledger.refunded(charge) <= ledger.charged(charge),
        // A refused refund leaves the ledger unchanged.
        r is Err ==> ledger == old(ledger),
        // A refund goes back to the card that paid, or to its replacement once that card has expired.
        r is Ok ==> refunded_to(old(ledger).refund_card(charge), amount_cents),
```

</details>

### Invariants

<details>
<summary>A refund never takes the total past the original charge</summary>

<img src="refund-plan.assets/the-cap.webp" alt="The cap is a balance of 100: refunds of 60 and 40 are accepted and spend it to zero, and a further refund of 1 is refused with the ledger unchanged." width="560">

**Caption:** Refunds of 60 and 40 spend the charge of 100 down to zero, and a further refund of 1 is refused.

**Formal spec**

[verified/verus/src/ledger.rs:12-27](https://github.com/example/refunds/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/verified/verus/src/ledger.rs#L12-L27)

```rust
pub fn apply_refund(ledger: &mut Ledger, charge: ChargeId, amount_cents: i64) -> (r: Result<RefundId, RefundError>)
    requires
        amount_cents >= 0,
    ensures
        // A refund never takes the total past the original charge.
        r is Ok ==> ledger.refunded(charge) == old(ledger).refunded(charge) + amount_cents
            && ledger.refunded(charge) <= ledger.charged(charge),
        r is Err ==> ledger == old(ledger),
        r is Ok ==> refunded_to(old(ledger).refund_card(charge), amount_cents),
```

**Tests**

<details>
<summary>Scenario: an accepted refund within what is left takes the total to 60</summary>

```gherkin
@test @planned @spot_refund_within_what_is_left
Scenario: an accepted refund within what is left takes the total to 60
  Given a charge of 100 with 0 refunded
  When  apply_refund(charge, 60) returns Ok
  Then  the refunded total is 60
```

</details>

<details>
<summary>Scenario: a refund past the charge is refused</summary>

```gherkin
@test @planned @spot_refund_past_the_charge
Scenario: a refund past the charge is refused
  Given a charge of 100 with 60 refunded
  When  apply_refund(charge, 41)
  Then  it returns an error
```

</details>

<details>
<summary>Scenario: an accepted refund that reaches the charge exactly takes the total to 100</summary>

```gherkin
@test @planned @spot_refund_to_the_charge
Scenario: an accepted refund that reaches the charge exactly takes the total to 100
  Given a charge of 100 with 60 refunded
  When  apply_refund(charge, 40) returns Ok
  Then  the refunded total is 100
```

</details>

</details>

<details>
<summary>A refused refund leaves the ledger unchanged</summary>

```mermaid
flowchart LR
    subgraph Before["Before: charge c-1 of 100, 60 refunded"]
        b["ledger: 1 refund of 60"]
    end
    subgraph After["After a refused refund of 41"]
        a["ledger: 1 refund of 60"]
    end
    Before -- "refund of 41 refused" --> After
```

**Caption:** A refund of 41 against 40 left is refused, and the ledger after it is the ledger before it.

**Formal spec**

[verified/verus/src/ledger.rs:12-27](https://github.com/example/refunds/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/verified/verus/src/ledger.rs#L12-L27)

```rust
pub fn apply_refund(ledger: &mut Ledger, charge: ChargeId, amount_cents: i64) -> (r: Result<RefundId, RefundError>)
    requires
        amount_cents >= 0,
    ensures
        r is Ok ==> ledger.refunded(charge) == old(ledger).refunded(charge) + amount_cents
            && ledger.refunded(charge) <= ledger.charged(charge),
        // A refused refund leaves the ledger unchanged.
        r is Err ==> ledger == old(ledger),
        r is Ok ==> refunded_to(old(ledger).refund_card(charge), amount_cents),
```

**Tests**

<details>
<summary>Scenario: a refund past the charge records nothing</summary>

```gherkin
@test @planned @spot_full_charge_records_nothing
Scenario: a refund past the charge records nothing
  Given a charge of 100 with 100 refunded
  When  apply_refund(charge, 1)
  Then  it returns an error
  And   the ledger is unchanged
```

</details>

<details>
<summary>Scenario: a refused refund for a charge the ledger doesn't have records nothing</summary>

```gherkin
@test @planned @spot_unknown_charge_records_nothing
Scenario: a refused refund for a charge the ledger doesn't have records nothing
  Given a ledger with no charge 7
  When  apply_refund(charge 7, 10) returns an error
  Then  the ledger is unchanged
```

</details>

</details>

<details>
<summary>A refund goes back to the card that paid, or to its replacement once that card has expired</summary>

```mermaid
flowchart TD
    r["refund of 40 on charge c-1, paid with card k-1"] --> q{"has k-1 expired?"}
    q -- no --> k1["40 goes to card k-1"]
    q -- "yes, replaced by k-2" --> k2["40 goes to card k-2"]
```

**Caption:** The card that paid, k-1, gets the refund unless it has expired; then its replacement, k-2, gets it.

**Formal spec**

[verified/verus/src/ledger.rs:12-27](https://github.com/example/refunds/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/verified/verus/src/ledger.rs#L12-L27)

```rust
pub fn apply_refund(ledger: &mut Ledger, charge: ChargeId, amount_cents: i64) -> (r: Result<RefundId, RefundError>)
    requires
        amount_cents >= 0,
    ensures
        r is Ok ==> ledger.refunded(charge) == old(ledger).refunded(charge) + amount_cents
            && ledger.refunded(charge) <= ledger.charged(charge),
        r is Err ==> ledger == old(ledger),
        // A refund goes back to the card that paid, or to its replacement once that card has expired.
        r is Ok ==> refunded_to(old(ledger).refund_card(charge), amount_cents),
```

**Tests**

<details>
<summary>Scenario: a refund goes back to the card that paid</summary>

```gherkin
@test @planned @spot_refund_to_paying_card
Scenario: a refund goes back to the card that paid
  Given a charge paid with card 4242, which has not expired
  When  apply_refund(charge, 10) returns Ok
  Then  the gateway refunded 10 to card 4242
```

</details>

<details>
<summary>Scenario: a refund on an expired card goes to its replacement</summary>

```gherkin
@test @planned @spot_refund_to_replacement
Scenario: a refund on an expired card goes to its replacement
  Given a charge paid with card 4242, which expired and was replaced by card 5555
  When  apply_refund(charge, 10) returns Ok
  Then  the gateway refunded 10 to card 5555
```

</details>

</details>

<details>
<summary>The gateway refunds exactly the amount it is given, to the card it is given</summary>

```mermaid
sequenceDiagram
    participant Ledger as apply_refund
    participant Gateway as Payment gateway
    Ledger->>Gateway: refund 33 cents to card k-1
    Gateway-->>Ledger: refunded 33 cents to card k-1
```

**Caption:** The gateway gets 33 cents for card k-1 and refunds exactly that, to that card.

**Tests**

<details>
<summary>Scenario: three refunds of 33 cents leave 1 cent to refund</summary>

```gherkin
@integration @planned
Scenario: three refunds of 33 cents leave 1 cent to refund
  Given a sandbox charge of 100 cents on card 4242
  When  gateway::refund(card 4242, 33) runs three times
  Then  the card statement shows three refunds of 33 cents
  And   the charge has 1 cent left to refund
```

</details>

</details>

<details>
<summary>The gateway handles a refund of 0 cents, and a negative refund never reaches it</summary>

```mermaid
flowchart TD
    a["refund of a cents"] --> q{"a >= 0?"}
    q -- "yes, a = 0" --> g["the gateway changes nothing on the card"]
    q -- "no, a = -1" --> r["refused before the gateway"]
```

**Caption:** A refund of 0 cents reaches the gateway and changes nothing; one of -1 cents is refused before it.

**Tests**

<details>
<summary>Scenario: a refund of 0 cents changes nothing on the card</summary>

```gherkin
@integration @planned
Scenario: a refund of 0 cents changes nothing on the card
  Given a sandbox charge of 100 cents on card 4242
  When  gateway::refund(card 4242, 0) runs
  Then  it returns Ok with no refund on the card statement, or Err with the statement unchanged
  And   the charge still has 100 cents left to refund
```

</details>

<details>
<summary>Scenario: a refund of -1 cents is refused before the gateway</summary>

```gherkin
@integration @planned
Scenario: a refund of -1 cents is refused before the gateway
  Given the same charge
  When  a refund of -1 cents is requested through the host's refund entrypoint
  Then  it is refused before the gateway is called, because no verified caller can pass -1
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Refunds

**Charge**:
The money a card paid for one order, such as 100 cents; **refunds** against it never add up to more.
_Avoid_: payment, transaction

**Refund**:
Money the ledger records going back to the **paying card**, such as 40 cents of a 100-cent **charge**.

**Paying card**:
The card a **charge** was paid with, such as card 4242, or its replacement once it has expired.
_Avoid_: source card

**`refunded_to`**:
Whether the card statement shows an amount coming back to a card; the proof knows only what the **payment
gateway** promises about it.

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools
allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, such as a refund of 41 on a **charge** of 100 with
60 refunded being refused.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself, here in Verus, and proved against it.

**`requires` / `ensures`**:
What callers must make true before they call `apply_refund`, and what it promises when it returns.

**`old(x)`**:
The ledger as it was when `apply_refund` was called.

## Relationships

- A **charge** has many **refunds**, and their total never passes the **charge**.
- Each **refund** goes to exactly one **paying card**.

## Flagged ambiguities

- "Card" meant both the card that paid and its replacement. Settled: a **refund** goes to the **paying card**,
  which is the replacement once the original has expired.

## Trusted Computing Base

**Payment gateway** *(assumed)*:
Refunds exactly the amount it is given, to the card it is given, for any amount of 0 cents or more.
→ [`src/gateway.rs:20-28`](https://github.com/example/refunds/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/src/gateway.rs#L20-L28)

</details>
