---
title: Formula triggers
description: Run a button's steps on a row when a formula turns on.
order: 2
related: automation/buttons, databases/formulas
---

A formula can carry steps, the same steps as a button. They run once on a row when an edit turns the formula **on**: from false to true, or from empty to a value.

![A formula trigger running when a row is completed](gif:)

## Set one up

1. Open a formula property's settings.
2. Under **When the formula turns on**, add steps.
3. Edit a row so the formula turns on, and watch the steps run.

## Good to know

- The steps run for edits you make in your browser, while the database is open. A change made by someone else runs in theirs, never twice.
- They run when the formula *turns* on, not every time a row is edited while it stays on.

## Example

A "Ready" formula that turns on when every checkbox of a review is ticked, and a step that adds the row to a "Releases" database.
