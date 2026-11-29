/*
 * Dix histoires prêtes à jouer, avec la troupe d'origine du studio : Alice, Bruno et Chloé.
 * Chaque ligne d'action n'utilise que des actions que le moteur sait jouer (verbe reconnu, personnage
 * nommé, repère du décor) : tests/histoires.test.js le vérifie pour les dix histoires.
 */
import RUMEUR from './exemple.js';

const TROUPE = `PERSONNAGE: ALICE | couleur=#d1495b | taille=1.66 | cheveux=#3b2418 | voix=aigue | genre=femme | age=adulte | silhouette=fine | coiffure=chignon | accessoire=echarpe
PERSONNAGE: BRUNO | couleur=#2e86ab | taille=1.82 | cheveux=#1c1c1c | voix=grave | genre=homme | age=adulte | silhouette=costaud | coiffure=courte | accessoire=cravate
PERSONNAGE: CHLOÉ | couleur=#edae49 | taille=1.50 | cheveux=#5a2a14 | peau=#a86b43 | genre=femme | age=ado | silhouette=ronde | coiffure=couettes | accessoire=lunettes`;

const histoire = (titre, corps) => `TITRE: ${titre}\n\n${TROUPE}\n\n${corps.trim()}\n`;

export const HISTOIRES = [
  {
    id: 'rumeur', titre: 'La Rumeur du boulanger',
    resume: 'Une rumeur enfle sur la place du village ; Bruno et Chloé décident de vérifier les faits.',
    texte: RUMEUR
  },
  {
    id: 'chat', titre: 'Le Chat de Madame Pruneau',
    resume: 'Le chat de la voisine a disparu : course-poursuite sur la place, jusqu\'à la fontaine.',
    texte: histoire('Le Chat de Madame Pruneau', `
SCÈNE 1 — EXT. PLACE DU VILLAGE — JOUR
[Alice s'assoit sur le banc.]
[Chloé entre en courant.]
CHLOÉ: (paniquée) Alice ! Le chat de Madame Pruneau s'est échappé !
ALICE: (surprise) Pompon ? Il ne sort jamais de chez lui !
[Chloé pointe la fontaine.]
CHLOÉ: Je l'ai vu filer vers la fontaine !
[Alice se lève.]
[Alice et Chloé courent vers la fontaine.]
CAMÉRA: travelling CHLOÉ
[Bruno entre.]
BRUNO: (étonné) Pourquoi tout le monde court ?
ALICE: (essoufflée) Le chat ! Tu ne l'as pas vu ?
[Bruno secoue la tête.]
[Chloé regarde Bruno.]
CHLOÉ: (inquiète) Il était juste là, je te jure.
[Bruno réfléchit.]
BRUNO: (calme) Les chats reviennent toujours là où on leur donne à manger.
[Bruno marche vers la porte.]
CAMÉRA: gros plan CHLOÉ
CHLOÉ: (joyeuse) La boulangerie ! Il adore les croissants !
[Alice rit.]
[Alice, Bruno et Chloé sortent par la porte.]
`)
  },
  {
    id: 'panne', titre: 'La Panne de courant',
    resume: 'Un soir d\'orage, la lumière s\'éteint chez Alice : chacun croit entendre un fantôme.',
    texte: histoire('La Panne de courant', `
SCÈNE 1 — INT. SALON D'ALICE — NUIT
LUMIÈRE: orage
[Alice et Bruno s'assoient sur le canapé.]
BRUNO: (calme) Quel temps. On ne verra pas la fin du film.
LUMIÈRE: nuit
ALICE: (effrayée) Bruno… la lumière vient de s'éteindre.
[Bruno sursaute.]
BRUNO: (nerveux) Ce n'est rien. Une panne, c'est tout.
[Alice se lève.]
[Alice marche vers la fenêtre.]
ALICE: (chuchote) Toute la rue est dans le noir.
[Chloé entre par la porte.]
CAMÉRA: contre-plongée CHLOÉ
CHLOÉ: (d'une voix grave) Bouh !
[Alice sursaute.]
[Bruno recule d'un pas.]
ALICE: (en colère) Chloé ! Tu m'as fait une peur bleue !
[Chloé rit.]
CHLOÉ: (amusée) Je venais juste rapporter vos lampes de poche.
[Bruno croise les bras.]
BRUNO: (ironique) Tu aurais pu frapper, comme tout le monde.
LUMIÈRE: tamisée
[Chloé s'assoit sur le canapé.]
CHLOÉ: (joyeuse) Bon, qui raconte la première histoire qui fait peur ?
`)
  },
  {
    id: 'danse', titre: 'Le Concours de danse',
    resume: 'Soirée néon au café : Chloé s\'est inscrite au concours, Bruno refuse de danser… pour l\'instant.',
    texte: histoire('Le Concours de danse', `
SCÈNE 1 — INT. CAFÉ DU COIN — NUIT
LUMIÈRE: néon
[Bruno s'installe à la table.]
[Alice et Chloé entrent.]
CHLOÉ: (enthousiaste) Ce soir, je gagne le concours de danse !
BRUNO: (moqueur) Tu as répété combien de temps ? Dix minutes ?
[Chloé croise les bras.]
CHLOÉ: (vexée) Trois semaines. Devant mon miroir.
[Alice pointe Bruno.]
ALICE: (amusée) Et toi, tu danses avec elle.
[Bruno secoue la tête.]
BRUNO: (calme) Hors de question. Je regarde, c'est tout.
CAMÉRA: plan large
[Chloé danse.]
[Alice rit.]
[Bruno regarde Chloé.]
BRUNO: (surpris) Attends… c'est vraiment bien, en fait.
[Bruno se lève.]
[Bruno marche vers Chloé.]
CAMÉRA: plan à deux BRUNO CHLOÉ
[Bruno et Chloé dansent.]
ALICE: (joyeuse) Je savais qu'il craquerait !
[Alice salue Bruno.]
`)
  },
  {
    id: 'foret', titre: 'Perdus dans la forêt',
    resume: 'Une randonnée tourne mal au crépuscule ; Chloé retrouve le chemin grâce à un arbre marqué.',
    texte: histoire('Perdus dans la forêt', `
SCÈNE 1 — EXT. FORÊT DES TROIS CHÊNES — CRÉPUSCULE
AMBIANCE: brouillard
[Bruno, Alice et Chloé marchent vers le centre.]
BRUNO: (sûr de lui) Encore dix minutes et on arrive au refuge.
ALICE: (inquiète) Tu disais déjà ça il y a une heure.
[Alice s'assoit sur la souche.]
[Chloé regarde l'arbre.]
CHLOÉ: (surprise) Attendez… cet arbre, on est déjà passés devant !
[Bruno réfléchit.]
BRUNO: (hésitant) Peut-être. Tous les arbres se ressemblent.
[Chloé court vers l'arbre.]
CAMÉRA: gros plan CHLOÉ
CHLOÉ: (joyeuse) Il y a une flèche peinte ! Le chemin part par là !
[Chloé pointe à droite.]
[Alice se lève.]
ALICE: (soulagée) Chloé, tu es notre héroïne.
[Bruno hoche la tête.]
BRUNO: (amusé) Bon. À partir de maintenant, c'est toi qui tiens la carte.
[Alice, Bruno et Chloé sortent à droite.]
`)
  },
  {
    id: 'entretien', titre: 'L\'Entretien d\'embauche',
    resume: 'Alice passe un entretien… et découvre que le recruteur est Bruno, son voisin bavard.',
    texte: histoire('L\'Entretien d\'embauche', `
SCÈNE 1 — INT. BUREAU DE L'AGENCE — JOUR
LUMIÈRE: intérieur
[Bruno s'assoit au bureau.]
[Alice entre par la porte.]
[Alice salue Bruno.]
ALICE: (nerveuse) Bonjour, je viens pour le poste de… Bruno ?
CAMÉRA: gros plan BRUNO
BRUNO: (surpris) Alice ! Je ne savais pas que tu cherchais du travail.
[Alice s'assoit.]
BRUNO: (sérieux) Bon. Restons professionnels. Pourquoi ce poste ?
ALICE: (calme) Parce que j'aime organiser, écouter et résoudre les problèmes.
[Bruno hoche la tête.]
BRUNO: Et votre plus grand défaut ?
[Alice réfléchit.]
ALICE: (ironique) Je réponds toujours à mon voisin quand il parle trop fort dans l'escalier.
[Bruno rit.]
[Chloé entre par la porte.]
CHLOÉ: (pressée) Bruno, ton rendez-vous suivant est arrivé !
[Bruno se lève.]
BRUNO: (joyeux) Alice, vous commencez lundi.
[Alice se lève.]
[Chloé regarde Alice.]
`)
  },
  {
    id: 'pluie', titre: 'Sous la pluie',
    resume: 'Un soir de pluie, Bruno attend sous le lampadaire ; Alice arrive avec une nouvelle qui change tout.',
    texte: histoire('Sous la pluie', `
SCÈNE 1 — EXT. RUE DES LILAS — NUIT
AMBIANCE: pluie
[Bruno marche vers le lampadaire.]
[Bruno regarde à gauche.]
[Alice entre en courant.]
ALICE: (essoufflée) Désolée ! Le bus ne venait pas.
BRUNO: (calme) Ce n'est rien. J'aime bien la pluie, en fait.
[Alice rit.]
ALICE: (sérieuse) Bruno, il faut que je te dise quelque chose.
[Bruno se retourne.]
ALICE: (triste) J'ai obtenu le poste… à Montréal. Je pars dans un mois.
CAMÉRA: gros plan BRUNO
[Bruno réfléchit.]
BRUNO: (ému) Montréal. C'est loin. Et c'est formidable.
[Alice pleure.]
[Bruno marche vers Alice.]
BRUNO: (doux) On s'écrira. Et je viendrai voir la neige.
CAMÉRA: plan à deux ALICE BRUNO
[Alice hoche la tête.]
[Chloé entre.]
CHLOÉ: (joyeuse) Vous êtes trempés ! Venez, le café ferme dans dix minutes !
[Alice, Bruno et Chloé courent vers la porte.]
`)
  },
  {
    id: 'lettre', titre: 'La Lettre anonyme',
    resume: 'Une lettre mystérieuse au café met Chloé sur une piste… qui mène droit à Bruno.',
    texte: histoire('La Lettre anonyme', `
SCÈNE 1 — INT. CAFÉ DU COIN — JOUR
[Chloé s'assoit à la table.]
[Alice entre.]
[Alice marche vers Chloé.]
ALICE: (chuchote) Tu l'as reçue, toi aussi ? La lettre sans signature ?
CHLOÉ: (inquiète) « Rendez-vous ce soir, devant la porte de la mairie. »
[Alice regarde le comptoir.]
ALICE: (soupçonneuse) L'écriture… je la connais.
[Chloé réfléchit.]

SCÈNE 2 — EXT. RUE DE LA MAIRIE — NUIT
LUMIÈRE: nuit
[Alice et Chloé avancent vers la porte.]
[Bruno surgit.]
[Chloé sursaute.]
CAMÉRA: contre-plongée BRUNO
BRUNO: (joyeux) Surprise ! Bon anniversaire, Chloé !
[Chloé pleure.]
CHLOÉ: (émue) Vous… vous vous en êtes souvenus ?
[Alice rit.]
ALICE: (amusée) La lettre, c'était l'idée de Bruno. Son écriture le trahit toujours.
[Bruno salue Chloé.]
[Alice, Bruno et Chloé dansent.]
`)
  },
  {
    id: 'fete', titre: 'La Fête du village',
    resume: 'Le jour de la fête, tout va de travers… jusqu\'au feu d\'artifice sur la place.',
    texte: histoire('La Fête du village', `
SCÈNE 1 — EXT. PLACE DU VILLAGE — JOUR
[Alice marche vers la fontaine.]
ALICE: (stressée) Il manque les guirlandes, la musique et le gâteau.
[Bruno entre en courant.]
BRUNO: (essoufflé) Le gâteau est tombé du camion !
[Alice se retourne.]
CAMÉRA: gros plan ALICE
ALICE: (furieuse) Tombé ?! Le gâteau de trois étages ?!
[Chloé entre.]
CHLOÉ: (calme) Pas de panique. J'ai un plan.
[Chloé chuchote à Alice.]
[Alice hoche la tête.]
[Bruno regarde Chloé.]

SCÈNE 2 — EXT. PLACE DU VILLAGE — CRÉPUSCULE
LUMIÈRE: crépuscule
[Alice, Bruno et Chloé marchent vers le centre.]
BRUNO: (surpris) Cent crêpes empilées… c'est mieux qu'un gâteau !
CHLOÉ: (fière) Et la musique, c'est nous.
CAMÉRA: plan large
[Chloé danse.]
[Bruno danse.]
[Alice rit.]
CAMÉRA: plongée
ALICE: (joyeuse) Bonne fête à tout le village !
[Alice salue.]
`)
  },
  {
    id: 'course', titre: 'Le Défi de la course',
    resume: 'Bruno parie qu\'il bat Chloé à la course autour de la place : la revanche ne tourne pas comme prévu.',
    texte: histoire('Le Défi de la course', `
SCÈNE 1 — EXT. PLACE DU VILLAGE — MATIN
LUMIÈRE: aube
[Bruno et Chloé marchent vers la gauche.]
BRUNO: (sûr de lui) Jusqu'au banc et retour. Le perdant offre les croissants.
CHLOÉ: (moqueuse) Prépare ton porte-monnaie.
[Alice marche vers le centre.]
ALICE: (amusée) À vos marques… prêts… partez !
[Bruno et Chloé courent vers le banc.]
CAMÉRA: travelling BRUNO
[Chloé court vers la fontaine.]
[Bruno s'assoit sur le banc.]
BRUNO: (essoufflé) Pause… juste une petite pause…
[Chloé court vers Alice.]
CAMÉRA: gros plan CHLOÉ
CHLOÉ: (joyeuse) Victoire !
[Alice rit.]
[Bruno se lève.]
[Bruno marche vers Alice.]
BRUNO: (déçu) J'exige une revanche. Demain. Sans croissants dans le ventre.
[Chloé croise les bras.]
CHLOÉ: (ironique) Tu dis ça chaque semaine.
[Alice pointe la porte.]
ALICE: Allez, les croissants n'attendent pas.
[Alice, Bruno et Chloé sortent par la porte.]
`)
  }
];

export default HISTOIRES;
