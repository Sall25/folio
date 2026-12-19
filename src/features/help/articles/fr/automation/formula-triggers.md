---
title: Déclencheurs de formule
description: Lancez les étapes d'un bouton sur une ligne quand une formule devient vraie.
order: 2
related: automation/buttons, databases/formulas
---

Une formule peut porter des étapes, les mêmes que celles d'un bouton. Elles s'exécutent une fois sur une ligne quand une modification fait passer la formule à **vrai** : de faux à vrai, ou de vide à une valeur.

![Un déclencheur qui s'exécute quand une ligne est terminée](gif:)

## En configurer un

1. Ouvrez les paramètres d'une propriété formule.
2. Ajoutez des étapes à exécuter quand la formule devient vraie.
3. Modifiez une ligne pour que la formule devienne vraie : les étapes s'exécutent.

## Bon à savoir

- Les étapes s'exécutent pour les modifications faites dans votre navigateur, base ouverte. Un changement fait par quelqu'un d'autre s'exécute chez lui, jamais deux fois.
- Elles s'exécutent quand la formule *devient* vraie, pas à chaque modification tant qu'elle le reste.

## Exemple

Une formule « Prêt » qui devient vraie quand toutes les cases d'une relecture sont cochées, et une étape qui ajoute la ligne à une base « Publications ».
