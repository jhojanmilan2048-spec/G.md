// A14 — contrato del servicio de shell que corre bajo Shizuku (uid shell).
package com.example.marionettassistant.manos;

interface IShizukuShell {
    // Obligatorio para los UserService de Shizuku: id fijo de destrucción.
    void destroy() = 16777114;

    // Ejecuta UN comando ya validado por ManosPolicy y devuelve
    // "OK:<salida>" o "ERR<código>:<salida>". Nunca recibe texto libre
    // del usuario ni del modelo: solo lo que fabrica comandoShell().
    String ejecutar(String comando) = 1;
}
