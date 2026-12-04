// PROPESA · sitio público
(function () {
  var raiz = document.documentElement;
  var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var observa = 'IntersectionObserver' in window;
  if (!quieto && observa) raiz.classList.add('js');

  document.addEventListener('DOMContentLoaded', function () {
    var portada = document.querySelector('.portada');
    var cabecera = document.querySelector('.cabecera');


    // Cabecera transparente sobre el mapa, de vidrio al bajar. Como las barras de iOS, se vuelve clara
    // cuando lo que tiene debajo es una sección clara (el CSS solo lo aplica en tema claro).
    if (cabecera) {
      var claras = document.querySelectorAll('.seccion-clientes, .clara');
      var pendiente = false;
      var marca = function () {
        pendiente = false;
        cabecera.classList.toggle('solida', window.scrollY > 40);
        var y = cabecera.offsetHeight / 2, sobreClaro = false;
        for (var i = 0; i < claras.length; i++) {
          var r = claras[i].getBoundingClientRect();
          if (r.top <= y && r.bottom > y) { sobreClaro = true; break; }
        }
        cabecera.classList.toggle('sobre-claro', sobreClaro);
      };
      marca();
      var pide = function () { if (!pendiente) { pendiente = true; requestAnimationFrame(marca); } };
      window.addEventListener('scroll', pide, { passive: true });
      window.addEventListener('resize', pide, { passive: true });
    }

    // Cierra el menú del teléfono al elegir una sección.
    var menu = document.querySelector('.menu');
    if (menu) menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) menu.removeAttribute('open');
    });
  });
})();
