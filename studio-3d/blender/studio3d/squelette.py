# SPDX-License-Identifier: GPL-3.0-or-later
"""Squelette de référence « studio-humanoide/1 » et reconnaissance des noms d'os.

Ce module n'utilise pas bpy : il est testable avec un Python ordinaire.
Le squelette de référence fixe les os que le studio sait animer. Les noms d'os des rigs
courants (Rigify, Mixamo, conventions anglaises) sont reconnus automatiquement et
traduits vers les noms du studio dans le manifeste.
"""

import re

FORMAT_SQUELETTE = "studio-humanoide/1"

# Os du squelette de référence : nom studio → (parent, obligatoire, direction de repos canonique).
# La direction canonique est celle du studio (personnage debout, bras le long du corps,
# regard vers +Z en glTF / -Y en Blender) : « haut », « bas » ou « avant ».
OS_REFERENCE = {
    "bassin":        (None,           True,  "haut"),
    "colonne":       ("bassin",       True,  "haut"),
    "poitrine":      ("colonne",      False, "haut"),
    "cou":           ("poitrine",     True,  "haut"),
    "tete":          ("cou",          True,  "haut"),
    "epaule.L":      ("poitrine",     False, "cote"),
    "bras.L":        ("epaule.L",     True,  "bas"),
    "avant_bras.L":  ("bras.L",       True,  "bas"),
    "main.L":        ("avant_bras.L", True,  "bas"),
    "epaule.R":      ("poitrine",     False, "cote"),
    "bras.R":        ("epaule.R",     True,  "bas"),
    "avant_bras.R":  ("bras.R",       True,  "bas"),
    "main.R":        ("avant_bras.R", True,  "bas"),
    "cuisse.L":      ("bassin",       True,  "bas"),
    "jambe.L":       ("cuisse.L",     True,  "bas"),
    "pied.L":        ("jambe.L",      True,  "avant"),
    "orteils.L":     ("pied.L",       False, "avant"),
    "cuisse.R":      ("bassin",       True,  "bas"),
    "jambe.R":       ("cuisse.R",     True,  "bas"),
    "pied.R":        ("jambe.R",      True,  "avant"),
    "orteils.R":     ("pied.R",       False, "avant"),
}

OBLIGATOIRES = [n for n, (_, oblig, _) in OS_REFERENCE.items() if oblig]

# Alias reconnus (comparés après normalisation : minuscules, sans préfixes connus, « _l » → « .l »).
# Les noms de côté sont donnés pour la gauche (.l) ; la droite est déduite.
_ALIAS_CENTRE = {
    "bassin": ["bassin", "hips", "hip", "pelvis", "root_hips", "spine"],
    # « spine » vient tôt : chez Rigify il est déjà pris par le bassin, chez Mixamo c'est la colonne basse.
    "colonne": ["colonne", "spine.001", "spine", "spine1", "spine_01", "abdomen", "torso"],
    "poitrine": ["poitrine", "spine.003", "spine.002", "spine2", "spine_02", "spine_03", "chest", "upperchest", "upper_chest"],
    "cou": ["cou", "spine.004", "neck", "neck_01", "neck1"],
    "tete": ["tete", "tête", "spine.006", "head"],
}
_ALIAS_COTE = {
    "epaule": ["epaule", "shoulder", "clavicle"],
    "bras": ["bras", "upper_arm", "upperarm", "arm"],
    "avant_bras": ["avant_bras", "forearm", "lowerarm", "lower_arm"],
    "main": ["main", "hand"],
    "cuisse": ["cuisse", "thigh", "upleg", "up_leg", "upperleg", "upper_leg"],
    "jambe": ["jambe", "shin", "leg", "calf", "lowerleg", "lower_leg", "knee"],
    "pied": ["pied", "foot"],
    "orteils": ["orteils", "toe", "toebase", "toes", "ball"],
}

_PREFIXES = re.compile(r"^(def[-_.]|mixamorig\d*:|mixamorig_|armature[|:]|bip0?1[ _]|cc_base_|rig[|:])", re.I)


def normaliser(nom):
    """Nom d'os ramené à une forme comparable, et côté détecté ('l', 'r' ou None)."""
    n = _PREFIXES.sub("", nom.strip()).lower()
    cote = None
    # Mixamo : LeftArm / RightArm
    m = re.match(r"^(left|right)(.+)$", n)
    if m:
        cote = "l" if m.group(1) == "left" else "r"
        n = m.group(2)
    # Le séparateur est obligatoire : sinon « shoulder » serait lu « shoulde » + côté droit.
    m = re.match(r"^(.+?)[._ -](l|r|left|right)$", n)
    if m and cote is None:
        cote = "l" if m.group(2) in ("l", "left") else "r"
        n = m.group(1)
    n = n.strip("._- ")
    return n, cote


def correspondance(noms_os):
    """Associe chaque os du squelette de référence à un os du rig (ou rien).

    Renvoie (carte, inconnus) : carte = {nom studio: nom réel}, inconnus = os du rig non reconnus.
    Les twist bones de Rigify (« DEF-upper_arm.L.001 ») ne remplacent jamais l'os principal.
    """
    carte = {}
    utilises = set()
    analyses = [(nom, *normaliser(nom)) for nom in noms_os]
    # Priorité aux noms exacts du studio, puis aux alias dans l'ordre déclaré.
    for studio in OS_REFERENCE:
        base, _, suffixe = studio.partition(".")
        cote_voulu = suffixe.lower() or None
        alias = _ALIAS_CENTRE.get(studio) or _ALIAS_COTE.get(base, [])
        for a in alias:
            trouve = next((nom for nom, n, cote in analyses
                           if nom not in utilises and n == a and cote == cote_voulu), None)
            if trouve:
                carte[studio] = trouve
                utilises.add(trouve)
                break
    inconnus = [nom for nom in noms_os if nom not in utilises]
    return carte, inconnus


def manquants(carte):
    """Os obligatoires du squelette de référence absents de la correspondance."""
    return [n for n in OBLIGATOIRES if n not in carte]


# Formes du visage (shape keys) reconnues : rôle studio → noms acceptés, dans l'ordre de préférence.
# Un tuple désigne une paire de formes jouées ensemble (côtés gauche et droit, conventions ARKit).
FORMES = {
    "visemes": {
        "ouvert": ["bouche_ouvert", "bouche_a", "mouthopen", "jawopen", "viseme_aa", "a"],
        "O": ["bouche_o", "viseme_o", "o", "mouthfunnel"],
        "M": ["bouche_m", "bouche_mbp", "viseme_pp", "mouthclose"],
        "E": ["bouche_e", "viseme_e", "e"],
        "F": ["bouche_f", "bouche_fv", "viseme_ff"],
    },
    "expressions": {
        "joie": ["expr_joie", "expr_sourire", "joie", "sourire", "smile", "happy", ("mouthsmileleft", "mouthsmileright"), "mouthsmile"],
        "colere": ["expr_colere", "colere", "angry", ("browdownleft", "browdownright"), "browdown"],
        "tristesse": ["expr_triste", "expr_tristesse", "tristesse", "sad", ("mouthfrownleft", "mouthfrownright"), "mouthfrown"],
        "surprise": ["expr_surprise", "surprise", "surprised", "browinnerup"],
        "peur": ["expr_peur", "peur", "fear", "afraid"],
        "inquietude": ["expr_inquietude", "inquietude", "worried", "expr_concentration"],
    },
    "yeux": {
        "clignement": ["clignement", "blink", ("eyeblinkleft", "eyeblinkright"), ("eyeblink_l", "eyeblink_r"), "eyeblink", "eyesclosed", "eyes_closed"],
    },
}


def formes_visage(noms_formes):
    """Associe les shape keys aux rôles du studio (visèmes, expressions, clignement).

    La valeur d'un rôle est un nom de forme, ou une liste de noms pour une paire gauche/droite.
    """
    index = {re.sub(r"\s", "", n.lower()): n for n in noms_formes}
    resultat = {}
    for groupe, roles in FORMES.items():
        resultat[groupe] = {}
        for role, alias in roles.items():
            for a in alias:
                if isinstance(a, tuple):
                    if all(x in index for x in a):
                        resultat[groupe][role] = [index[x] for x in a]
                        break
                elif a in index:
                    resultat[groupe][role] = index[a]
                    break
    return resultat


def noms_formes_utilisees(formes):
    """Liste à plat des shape keys utilisées par le studio (pour n'exporter qu'elles)."""
    noms = []
    for roles in formes.values():
        for valeur in roles.values():
            noms += valeur if isinstance(valeur, list) else [valeur]
    return sorted(set(noms))
