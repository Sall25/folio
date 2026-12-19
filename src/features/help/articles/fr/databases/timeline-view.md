---
title: Vue chronologie
description: Les lignes en barres entre deux dates, avec des dépendances entre elles.
order: 7
new: true
related: databases/views
---

Une chronologie montre chaque ligne comme une barre, de sa date de début à sa date de fin : vous voyez ce qui se passe quand, et ce qui se chevauche.

![Déplacer et redimensionner des barres](gif:)

## La mettre en place

Ajoutez une vue **Chronologie** et choisissez la propriété date qu'elle utilise. Une période donne à chaque barre son début et sa fin.

## Déplacer et redimensionner

Faites glisser une barre pour la déplacer dans le temps ; tirez ses bords pour changer sa durée. Dézoomez pour voir des mois, zoomez pour voir des jours.

## Dépendances

Activez **Dépendances** dans les options de la vue pour relier des lignes : cette tâche ne peut pas commencer avant que celle-là se termine. La chronologie dessine une flèche d'une barre à l'autre.
