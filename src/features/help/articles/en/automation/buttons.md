---
title: Buttons
description: A button runs steps in one click: add pages, edit rows, insert blocks, open a page.
order: 1
related: automation/formula-triggers, databases/properties
---

Type `/button` to add a button block, or add a **Button** property to a database so every row gets one.

![Setting up a button's steps](gif:)

## Steps

Name the button, then add steps under **When button is clicked**. They run in order:

- **Add page to…** a database, with properties filled in.
- **Edit pages in…** a database: change properties of the rows that match.
- **Insert blocks** into the page, from blocks you type.
- **Show confirmation** before going on.
- **Open page** when it's done.

## Values worked out at the click

A property a step fills can use a fixed value, or one worked out when someone clicks: today, tomorrow, next week, or the person who clicked.

## Examples

- A "Log today" button that adds a row with today's date.
- A "Done" button on each task that sets its status and the date it was finished.
