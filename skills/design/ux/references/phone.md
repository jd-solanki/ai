# Phone

**Goal:** at phone width, every surface takes the form a native app gives it.

1. List every surface on the screen: menus, selects, popovers, dialogs, side panels,
   tables, tabs, navigation.
2. Give each its phone form from the table, judged by its worst case
   (`states.md`, Worst-case data).
3. Apply the rules under the table.

Done when every surface on the list has its phone form, and every rule that applies holds
at phone width.

| Surface | Phone form |
| --- | --- |
| Menu or select whose list fits the screen | The same anchored menu. |
| Menu or select that would scroll, needs descriptions, or opens a submenu | Bottom drawer. |
| Large or growing list, searchable select, combobox | Full-height bottom drawer, search field on top. |
| Menu with a growing part (recent projects) | A capped few, then "See all", which opens that full-height drawer. |
| Popover | Bottom drawer. One or two lines of help stay anchored and open on tap. |
| Tooltip, hover card | Visible text, or a tappable info button. |
| Yes or no dialog | The same centred dialog. |
| Dialog or side panel with a form | Full screen: close at the start of the top bar, Save at its end. One short field: bottom drawer. |
| Side panel with a few details or controls | Bottom drawer. |
| Side panel with a record, or content that grows | A page with its own URL. |
| Filters panel | Bottom drawer that leaves some results and the result count in view. Many filters: full height, "Show 24 results" fixed at the bottom. |
| Table, to look up one record | A list: two or three key fields per row; the row opens the record. |
| Table, to compare records | The same table, scrolling sideways in its own box: header row and first column fixed, the next column cut off. |
| Pagination | "Load more". Previous and Next with "Page 2 of 9" where position matters, as in an audit log. |
| Tabs | Up to five short labels as equal segments. More: one row that scrolls sideways, the last visible tab cut off. |
| Navigation, three to five sections | A bottom bar on every top-level screen: an icon and a one or two word label each, places only. |
| Navigation, more sections or two levels | A visible "Menu" button, in place of the bottom bar. |
| Right-click menu | A visible "More" button with the same actions. |
| Date picker | The native date input. A range: full-screen calendar. A far date, such as a birthday: typed. |
| Toast | One at a time, full width, above any bottom bar; at the top while the keyboard is open. |
| Command palette | A search button that opens a full-screen search. Every command also has a visible home. |
| Multi-step form | Full-screen steps, each with its own history entry. |

## Bottom drawer

- It has a title and a visible Close button; many users never find the swipe.
- Back closes it and keeps the user on the page. Every full-height drawer and full-screen
  dialog gets a history entry.
- One at a time: for a next step, swap its content and show a Back button inside.
- A fixed list or a few controls: it fits its content, up to half the screen. A list from
  the server: it opens at once at full height, and loading, empty and error with Retry
  show inside.
- The title, search field and actions stay fixed while the body scrolls.
- On open, focus the drawer itself, so the keyboard waits for a tap on a field.
- Swipe, outside tap and Back all count as closing: with unsaved input, ask first.

## Touch and keyboard

- Every swipe, drag and long press has a visible control that does the same: Previous and
  Next on a carousel, "Move up" and "Move down" for reordering, a button for a row's swipe
  action.
- The keyboard covers about the bottom half of the screen, fixed bottom bars included.
  Save sits in the top bar, or in the page right after the last field.
- Autofocus a field only on a screen whose whole point is typing: search, a one-time code.
