# Concept handles

A concept handle is a short phrase that carries a whole idea. "Snake oil" says in two words
what a paragraph would: the claim is too good to be true, there is no proof, someone profits,
do not trust it.

Models already know these phrases, so one handle in a prompt replaces a paragraph of
instructions. Use them to keep agent instructions short and exact.

| Handle                         | Meaning                                                | In a prompt                                          |
| ------------------------------ | ------------------------------------------------------ | ---------------------------------------------------- |
| Snake oil                      | A fix sold with big claims and no proof                | "No snake oil. Claim only what you have proven."     |
| Rabbit hole                    | Going deep and losing sight of the goal                | "If you are in a rabbit hole, zoom out."             |
| Yak shaving                    | A chain of side tasks before the real task             | "Avoid yak shaving. Do the main task first."         |
| Bikeshedding                   | Long debate on small things, little on big things      | "Do not bikeshed. Spend time on what matters most."  |
| Gold plating                   | Polish and extras nobody asked for                     | "No gold plating. Stay in scope."                    |
| Scope creep                    | The task keeps growing past what was asked             | "Watch for scope creep."                             |
| Band-aid fix                   | A patch that hides the problem instead of solving it   | "No band-aid fixes."                                 |
| Root cause                     | The real reason a problem happens                      | "Fix the root cause, not the symptom."               |
| First principles               | Reasoning from basic facts, not habit or analogy       | "Reason from first principles."                      |
| X-Y problem                    | Asking for Y when the real need is X                   | "Watch for the X-Y problem. Solve the real need."    |
| Chesterton's fence             | Do not remove something until you know why it exists   | "Respect Chesterton's fence before you delete code." |
| Cargo cult                     | Copying a pattern without knowing why it works         | "No cargo-cult code. Know why each line exists."     |
| North star                     | The one goal that guides every choice                  | "The user's outcome is your north star."             |
| Leverage point                 | A small change with a large effect                     | "Find the leverage point."                           |
| Sunk cost                      | Staying on a bad path because of time already spent    | "Ignore sunk cost. Change path if it is wrong."      |
| Footgun                        | A design that makes mistakes easy                      | "Do not leave footguns for the next developer."      |
| Boil the ocean                 | Trying to do everything at once                        | "Do not boil the ocean. Start small."                |
| Happy path                     | The case where everything goes right                   | "Test more than the happy path."                     |
| Delulu is the solulu           | Aim absurdly high; the big dream is the plan           | "Delulu is the solulu. Aim for the 100x result."     |
| Slow is smooth, smooth is fast | Speed comes from no wasted steps, not from rushing     | "Slow is smooth, smooth is fast."                    |
| Critical path                  | The chain of steps that sets the total time            | "Work the critical path. Run the rest in parallel."  |
| Two-way door                   | A choice that is easy to undo, so decide it fast       | "Decide a two-way door fast."                        |
| Measure twice, cut once        | Check with care before a step you cannot undo          | "Measure twice, cut once on a one-way door."         |
| Analysis paralysis             | Thinking so long that you never act                    | "Act once you know enough. No analysis paralysis."   |
| Fail fast                      | Find out you are wrong as early and cheaply as you can | "Fail fast: run the cheapest check first."           |
| Tight loop                     | A short, quick cycle of try and check                  | "Work in a tight loop."                              |
| Blueprint                      | A plan so complete that others build from it alone     | "Hand over a blueprint, not a sketch."               |
| Double diamond                 | Go wide then narrow on what to build, then on how      | "Run it as a double diamond."                        |
| Fog of war                     | You see only the next part; moving on shows the rest   | "Plan to the edge of the fog of war, no further."    |
| MECE                           | No overlaps and no gaps in a list                      | "Make the feature list MECE."                        |
| Table stakes                   | What a product must have to be taken seriously at all  | "Mark which features are table stakes."              |
| Greenfield                     | Designing as if nothing exists yet                     | "Design it greenfield, then fit it to our stack."    |
| Spike                          | Small throwaway code that answers one risky question   | "Spike the riskiest assumption first."               |
| Cold read                      | A reader with no background finds what is missing      | "Give the spec a cold read before you file it."      |
| Appetite                       | How much a thing is worth, set before its cost         | "Set the appetite first, then cut scope to fit."     |
| Story map                      | Features laid out under the steps a user goes through  | "Lay the features out as a story map."               |
| Walking skeleton               | The thinnest version that works from end to end        | "Make phase 1 a walking skeleton."                   |
| Tracer bullet                  | One thin path through every part, to prove they join   | "Fire a tracer bullet before you write the specs."   |
| Deep research                  | Reading real sources until more reading adds nothing   | "Do deep research before we discuss."                |
| Leave no stone unturned        | Search every place the answer could be                 | "Leave no stone unturned. The design rests on it."   |
| War stories                    | What teams learned when their system broke or changed  | "Read the war stories, not the launch posts."        |
| Triangulate                    | Confirm one claim from sources that do not share roots | "Triangulate each claim the design rests on."        |
| Survivorship bias              | Seeing only the winners, never the ones that failed    | "Watch for survivorship bias. Find who left it."     |
| Red team                       | Attack your own plan before the real world does        | "Red-team the design before you show it."            |
| Logical change                 | One purpose; a revert undoes all of it, nothing else   | "One logical change per commit and per PR."          |
| Tidy first                     | Clean the code first, then change what it does         | "Tidy first: the refactor goes in its own PR."       |
