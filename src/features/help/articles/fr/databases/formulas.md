---
title: Formules
description: Calculez une valeur à partir des autres propriétés d'une ligne.
order: 10
related: automation/formula-triggers, databases/properties
---

Une propriété formule affiche une valeur calculée à partir des autres propriétés de la ligne : un total, une échéance, une étiquette, un oui ou non.

![Écrire une formule avec l'aide de l'éditeur](gif:)

## En écrire une

Ajoutez une propriété **Formule** et cliquez sur une cellule pour ouvrir l'éditeur. Insérez des propriétés par leur nom, et des fonctions depuis le panneau **Fonctions**, rangées en Logique, Texte, Nombres, Dates et Listes. Chaque fonction montre ce qu'elle fait et un exemple.

L'éditeur complète les noms pendant que vous tapez, souligne les erreurs et montre le résultat sur la ligne en cours.

## Exemples

- `if(prop("Fait"), "✓", "")` : une coche quand une case est cochée.
- `dateBetween(prop("Échéance"), now(), "days")` : les jours restants avant une échéance.
- `prop("Prix") * prop("Quantité")` : un total de ligne.

## Des formules qui lancent des étapes

Une formule peut aussi lancer des étapes quand elle devient vraie, comme un bouton qui s'appuie tout seul. Voir [Déclencheurs de formule](#/help/automation/formula-triggers).
