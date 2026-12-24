# Catalogue

The brief for the researcher. A **catalogue** lists every feature a product of this kind
can have, and how each one behaves, so that a person can pick by ID and slice the picks
into phases.

It describes what people see and do. Architecture, libraries, schemas and our own stack
stay out: the architecture and design stages start from a clean sheet.

## Where to look

Read the market leader, its direct alternatives, and at least two open-source products.
Help centres, release notes and developer docs come first. Where they are vague, read the
open-source code at a pinned commit.

Keep adding products until two in a row bring no new row. That is saturation, and the only
reason to stop.

## Rows

Group rows by area. Areas and rows are **MECE**: each feature has exactly one row.

| Column | Holds |
| --- | --- |
| ID | Two letters for the area and a number, `PG-07`. It never changes once written |
| Feature | Its common name |
| Behaviour | What the person does, what happens, and what happens at the edges. Each claim links its source. Where products disagree, each answer and who gives it |
| Who has it | The products you read for this row |
| Depends on | IDs it cannot work without |
| Suggestion | One of the words below, with a reason when it is not obvious |

| Suggestion | Meaning |
| --- | --- |
| Core | **Table stakes**: the product fails without it |
| Next | Wanted soon after |
| Later | Useful to some, when somebody asks |
| Skip | Costs more than it gives, or another row covers it |
| Elsewhere | Belongs to a neighbouring module, named |

Suggest from the need in **Idea**, not from how many products have the feature.

## Sections, in order

1. **Decision summary**, one page: what every product of this kind consists of, the
   journey (the activities a person goes through, in order), the choices that matter most
   with your suggestion for each, and the Core set as IDs.
2. **One-way doors**: each choice that is hard to change later, what it forces, what goes
   wrong when it comes late, and its rows. Include the doors that `Next` and `Later` rows
   hide.
3. **The rows**, by area.
4. **Unverified**: what no primary source confirms, and where official pages disagree.
5. **Sources**, with the date you read them.

## Bars

- The last two products read added no row.
- Every behaviour links a primary source or sits under **Unverified**.
- Every row has a suggestion, and every ID under **Depends on** exists.
