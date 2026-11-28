package com.example.marionettassistant.localengine;

/** Puente Java pequeño para invocar herramientas locales validadas por la app anfitriona. */
public interface LocalToolDispatcher {
    String execute(String name, String argumentsJson);
}
