---
title: Formulas
description: Work out a value from a row's other properties.
order: 10
related: automation/formula-triggers, databases/properties
---

A formula property shows a value worked out from the row's other properties: a total, a deadline, a label, a yes or no.

![Writing a formula with the editor's help](gif:)

## Write one

Add a **Formula** property and click a cell to open the formula editor. Insert properties by name, and functions from the **Functions** panel, grouped into Logic, Text, Numbers, Dates and Lists. Each function shows what it does and an example.

The editor completes names as you type, underlines mistakes, and previews the result on the current row.

## Examples

- `if(prop("Done"), "✓", "")`: a check mark when a box is ticked.
- `dateBetween(prop("Due"), now(), "days")`: days left before a due date.
- `prop("Price") * prop("Quantity")`: a line total.

## Formulas that run steps

A formula can also run steps when it turns on, like a button pressing itself. See [Formula triggers](#/help/automation/formula-triggers).
