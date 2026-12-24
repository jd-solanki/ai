# Deep research: proven architectures

The brief for the researcher. Do **deep research** into how **proven architectures** meet
needs like ours. Leave no stone unturned: every later choice rests on this report.

Three things come with this brief:

- **Idea**: what gets built, and for whom.
- The **drivers**: the few needs that shape the whole system, as numbers. A **hard driver**
  is one that the shape with the fewest parts misses.
- The path of the **catalogue**, which names the products of this kind.

A **proven architecture** runs in production today, near the size the drivers ask for, and
the team behind it published its code or wrote about it. Anything else is **unproven**,
however popular it is.

Report what others run, products and vendors by name. The choice of our own stack belongs
to a later stage.

## Where to look

What you remember and what a search result says are **leads**. A lead becomes a claim once
you open its source: the code, the deployment files, or the team's own words.

- The open-source products in the catalogue: their code and deployment files, at a pinned
  commit.
- **War stories**: what the teams that run such systems wrote about a rewrite, a migration
  or an outage.
- Systems in other fields that meet the same hard driver, and papers on it.

Look for the **modern** answer: what teams run now, what it replaced, and why they moved.
The move is the evidence.

Keep adding systems until every bar below holds.

## Systems

One row each.

| Column | Holds |
| --- | --- |
| System | What it does, who runs it, at what size, and the date of the source |
| Shape | Its parts, the data each one owns, how they talk, and where they run |
| Why | The driver that forced this shape |
| Moved from | What it replaced, and why |
| Regret | What the team would do differently |
| Our drivers | For each one: meets it, misses it, or unknown |

## Sections, in order

1. **Decision summary**, one page: the shapes in use, the drivers that decide between them,
   and the shape with the fewest parts that meets every driver.
2. **Shapes**: each distinct one, under its common name, with a mermaid diagram, who runs
   it, when it is the wrong choice, and what it costs to leave.
3. **Systems**: the rows.
4. **Hard drivers**: how proven systems meet each one.
5. **Unproven**: new approaches worth a spike, and claims no primary source confirms.
6. **Sources**, in the order you read them, with the date and what each one added.

## Bars

- **Saturation**: for the whole shape, and again for each hard driver, the last two systems
  read brought nothing new.
- **Opened**: every claim links the primary source you opened, or sits under **Unproven**.
- **Triangulated**: every claim that decides between shapes has two sources, neither resting
  on the other, or says that it has one.
- **Covered**: every driver has two systems that meet it, or is named as a gap.
- **Survivorship bias**: every shape names a team that left it and why, or lists the
  searches that found none.
