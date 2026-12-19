---
title: Boutons
description: Un bouton lance des étapes en un clic : ajouter des pages, modifier des lignes, insérer des blocs, ouvrir une page.
order: 1
related: automation/formula-triggers, databases/properties
---

Tapez `/bouton` pour ajouter un bloc bouton, ou ajoutez une propriété **Bouton** à une base pour que chaque ligne en ait un.

![Configurer les étapes d'un bouton](gif:)

## Les étapes

Nommez le bouton, puis ajoutez des étapes. Elles s'exécutent dans l'ordre :

- **Ajouter une page à…** une base, avec des propriétés remplies.
- **Modifier les pages de…** une base : changer les propriétés des lignes qui correspondent.
- **Insérer des blocs** dans la page, à partir de blocs que vous tapez.
- **Demander confirmation** avant de continuer.
- **Ouvrir une page** à la fin.

## Des valeurs calculées au clic

Une propriété qu'une étape remplit peut prendre une valeur fixe, ou une valeur calculée au moment du clic : aujourd'hui, demain, la semaine prochaine, ou la personne qui a cliqué.

## Exemples

- Un bouton « Noter aujourd'hui » qui ajoute une ligne datée du jour.
- Un bouton « Terminé » sur chaque tâche qui change son statut et note la date.
