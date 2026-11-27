// Applique le thème de couleurs choisi avant l'affichage, pour éviter un éclair de l'ancien thème.
try {
  var t = localStorage.getItem('theme');
  if (t && t !== 'auto') document.documentElement.setAttribute('data-theme', t);
} catch (e) {
  /* sans thème enregistré : couleurs automatiques */
}
