# Catalogue

The brief for the researcher. A **catalogue** lists the features a product of this kind can
have, and how the best products do them, so that a person can pick by ID.

It is one file, written in two passes. The caller names the pass:

- **The menu**: every feature in one line, to pick from.
- **The best answer**: how the best products do the rows the caller names, and which way
  wins.

It describes what people see and do. Architecture, libraries, schemas and our own stack
stay out: the architecture and design stages start from a clean sheet.

## Where to look

Help centres, release notes and developer docs come first. Where they are vague, read the
open-source code at a pinned commit.

- **The menu** reads the market leader, its direct alternatives, and at least two
  open-source products. Keep adding products until two in a row bring no new row.
- **The best answer** reads, for each feature, the products that do it best, and the
  specialists in that one feature, on the menu or not. Keep adding products until two in a
  row bring no better answer.

That is **saturation**, and the only reason to stop.

## Rows

Group rows by area, each area under a heading such as `### PG: Paging`. The board reads that
heading, the column names and the suggestion words, so keep them as they stand here. Areas and
rows are **MECE**: each feature has exactly one row.

| Column | Pass | Holds |
| --- | --- | --- |
| ID | Menu | Two letters for the area and a number, `PG-07`. It never changes once written |
| Feature | Menu | Its common name, and what a person can do with it, in one line |
| Who has it | Menu | The products you read for this row |
| Depends on | Menu | IDs it cannot work without |
| Suggestion | Menu | One of the words below, with a reason when it is not obvious |
| Behaviour | Best answer | What the person does, what happens, and what happens at the edges. Each claim links its source. Where products disagree, each answer and who gives it |
| Best | Best answer | The answer that serves **Idea** best, why, and what its users complain about |

| Suggestion | Meaning |
| --- | --- |
| Core | **Table stakes**: the product fails without it |
| Goal | The Goal needs it once the module is at its largest size |
| Decide | Could go either way. Say what speaks for each |
| Out | Costs more than it gives, or another row covers it |
| Elsewhere | Belongs to a neighbouring module, named |

Suggest from the need in **Idea**, not from how many products have the feature, nor from when
it would be built: the Phase stage sets the order.

## Sections, in order

1. **Decision summary**, one page: what every product of this kind consists of, the
   journey (the activities a person goes through, in order), the choices that matter most
   with your suggestion for each, and the Core set as IDs.
2. **One-way doors**: each choice that is hard to change later, what it forces, what goes
   wrong when it comes late, and its rows. Include the doors that `Out` rows hide.
3. **The rows**, by area.
4. **Unverified**: what no primary source confirms, and where official pages disagree.
5. **Sources**, with the date you read them.

## Bars

- **Both passes**: saturation, shown by the last two products read.
- **The menu**: every row fits one line and has a suggestion, every ID under **Depends on**
  exists, and every choice under **One-way doors** names its rows.
- **The best answer**: every row the caller named has a behaviour and a best, and every
  behaviour links a primary source or sits under **Unverified**.
