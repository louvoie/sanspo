// Applique, avant l'affichage, la couleur de l'onglet qui va s'ouvrir (évite un éclair d'une autre couleur).
try {
  var tabs = ['cardio', 'muscu', 'sports', 'sante', 'plus'];
  var hash = location.hash.replace(/^#\/?/, '');
  var first = hash.split(/[/?]/)[0];
  var retour = (hash.match(/[?&]retour=([a-z]+)/) || [])[1];
  var tab = tabs.indexOf(first) >= 0 ? first : retour && tabs.indexOf(retour) >= 0 ? retour : localStorage.getItem('lastTab');
  var themes = JSON.parse(localStorage.getItem('themes') || '{}');
  var t = themes[tab] || localStorage.getItem('theme');
  if (t && t !== 'auto') document.documentElement.setAttribute('data-theme', t);
} catch (e) {
  /* sans thème enregistré : couleurs automatiques */
}
