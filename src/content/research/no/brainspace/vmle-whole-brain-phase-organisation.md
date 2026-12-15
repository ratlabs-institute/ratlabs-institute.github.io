---
language: no
kind: paper
type: article
title: "A Toroidal Formulation of Laplacian Eigenmaps Captures Condition-Dependent Whole-Brain Phase Organisation"
description: "von Mises-Laplacian-eigenmaps for analyse av faseorganisering i hele hjernen."
status: preprint
order: 10
translationKey: vmle-whole-brain-phase-organisation
relatedProject: brainspace
explainer: vmle
authors:
  - name: "Marat Akhmadejev"
    affiliations: ["Institutt for fysikk og teknologi, Universitetet i Bergen"]
  - name: "Renate Grüner"
    affiliations: ["Institutt for fysikk og teknologi, Universitetet i Bergen"]
year: "2026"
citeKey: akhmadejev2026vmle
pdf: /downloads/papers/vmle-whole-brain-phase-organisation.pdf
code: https://github.com/ratlabs-institute/vmle-whole-brain-phase-organisation
topics:
  - "Laplacian eigenmaps"
  - "Dimensjonsreduksjon"
  - "Kuramoto-ordensparameter"
  - "Analyse av hjernetilstander"
  - "Fasebasert organisering"
---

Hjernens aktivitetstilstand antas å bevege seg innenfor et lavdimensjonalt tilstandsrom, slik studier av nevral populasjonsaktivitet tyder på. Likevel har ingen representasjon av selve tilstandsrommet så langt vist at banen til hjernens aktivitetstilstand er kontinuerlig i tid, har en konsistent form og følger en forutsigbar dynamikk, en kombinasjon som ville gjort det mulig å modellere hjernens dynamikk direkte fra data. Laplacian eigenmaps gir per konstruksjon en kontinuerlig bane i tid, basert på en tilnærming av tilstandsrommets geometri. Vi introduserer von Mises Laplacian eigenmaps (vMLE), en toroidal variant av Laplacian eigenmaps som måler likhet mellom aktivitetstilstander direkte ut fra faseforskjeller mellom hjerneregioner.

Vi anvender metoden på data fra funksjonell magnetresonanstomografi med 177 deltakere, målt i hvile og under filmtitting. I alle de 1 416 målingene gir vMLE en lavdimensjonal representasjon med konsistent form, bygget opp av moder ordnet etter hvor jevne de er. I de to første ordenene roterer hver mode på en konsistent, oscillerende måte, som gir den en veldefinert fase og amplitude og en forutsigbar dynamikk, og avdekker gjentakende sykluser av koordinert aktivitet mellom hjerneregioner.

Den første moden følger hjernens samlede synkronisering. Sensoriske nettverk og oppmerksomhetsnettverk er tettere koblet til den enn nettverk for mer sammensatt, høyere ordens prosessering, noe som i grove trekk speiler hjernens prosesseringshierarki. I de fleste målingene fanger den andre moden opp en egen syklus som veksler med den første, og default mode-nettverket er det eneste nettverket som er tydelig koblet til den i hvile. Under filmtitting svekkes denne koblingen markant. At organiseringen avhenger av tilstanden, tyder på at vMLE fanger opp funksjonelt meningsfull struktur, og at metoden kan bygge bro mellom analyse og modellering av hjernetilstandsdynamikk.
