Status: draft

# Loan Renewal Specification

| Author(s) | Tags |
| --- | --- |
| Library | `loans`, `renewal`, `dates` |

# Summary

- **What it does:** a member renews a loan.
- **Entrypoints:**
  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan.

## Decisions

# Entrypoints

## 1. `POST /loans/{id}/renew` → `renew_loan`

- **Description:** The loan page asks to renew a loan.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`src/loans.rs:12-16`](https://github.com/example/loans/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/src/loans.rs#L12-L16)

```rust
pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)
    ensures
        // A renewal moves the due date 14 days later
        renew_post(*old(loan), *loan, today, r),
```

</details>



### Invariants

<details>
<summary>A renewal moves the due date 14 days later</summary>

```mermaid
flowchart LR
    due["due on day 10"] -- "renewed on day 3" --> later["due on day 24"]
```

**Caption:** A loan due on day 10 and renewed on day 3 is due on day 24.

**Formal spec**

[`src/loans.rs:12-16`](https://github.com/example/loans/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/src/loans.rs#L12-L16)

```rust
pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)
    ensures
        // A renewal moves the due date 14 days later
        renew_post(*old(loan), *loan, today, r),
```

[`spec/loans.rs:3-6`](https://github.com/example/loans/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/spec/loans.rs#L3-L6)

```rust
pub open spec fn renew_post(before: Loan, after: Loan, today: Day, r: Result<(), RenewError>) -> bool {
    &&& renewable(before, today) ==> after.due == before.due + 14
}
```

**Tests**

<details>
<summary>Scenario: a loan due on day 10 renewed on day 3 is due on day 24</summary>

```gherkin
@test @proved @spot_renew_on_day_3
Scenario: a loan due on day 10 renewed on day 3 is due on day 24
  Given a loan due on day 10
  When  renew_loan runs on day 3
  Then  the loan is due on day 24
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Loans

**`renew_post`**:
A loan due on day 10 and renewed on day 3 is due on day 24.

## Relationships

## Flagged ambiguities

## Trusted Computing Base

</details>
