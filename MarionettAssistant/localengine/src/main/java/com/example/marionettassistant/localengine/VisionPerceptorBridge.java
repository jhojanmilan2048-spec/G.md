package com.example.marionettassistant.localengine;

import com.google.ai.edge.litertlm.Backend;
import com.google.ai.edge.litertlm.Content;
import com.google.ai.edge.litertlm.Contents;
import com.google.ai.edge.litertlm.Conversation;
import com.google.ai.edge.litertlm.ConversationConfig;
import com.google.ai.edge.litertlm.Engine;
import com.google.ai.edge.litertlm.EngineConfig;
import com.google.ai.edge.litertlm.Message;
import com.google.ai.edge.litertlm.SamplerConfig;

import java.util.Collections;
import java.util.Map;

/**
 * Motor independiente para el perceptor visual rápido (FastVLM 0.5B).
 *
 * Se mantiene separado de {@link LiteRtLmBridge} a propósito: así el motor de Gemma puede
 * seguir inicializado en modo texto (chat, documentos) mientras este se carga y se libera
 * solo durante una sesión de pantalla. Mezclar ambos en un único {@link Engine} obligaría a
 * reconstruir el motor de 2,59 GB cada vez, que es justo el coste que se quiere eliminar.
 *
 * Contrato:
 * - Solo devuelve texto descriptivo corto; nunca conversa ni recibe historial.
 * - El presupuesto de salida está acotado para que la descripción llegue en décimas de segundo.
 * - No guarda nada en disco ni registra el contenido de la captura.
 */
public final class VisionPerceptorBridge implements AutoCloseable {

    private static final int MAX_PROMPT_CHARS = 600;
    private static final int MAX_OUTPUT_TOKENS = 96;
    private static final int MIN_OUTPUT_TOKENS = 16;

    private Engine engine;
    private String activeBackend = "NONE";

    public synchronized void initialize(String modelPath, String cachePath, boolean preferGpu) {
        if (engine != null && engine.isInitialized()) return;
        closeEngineQuietly();

        RuntimeException gpuFailure = null;
        if (preferGpu) {
            try {
                engine = initializeWithBackend(modelPath, cachePath, new Backend.GPU());
                activeBackend = "GPU";
                return;
            } catch (RuntimeException failure) {
                gpuFailure = failure;
                closeEngineQuietly();
            }
        }

        try {
            engine = initializeWithBackend(modelPath, cachePath, new Backend.CPU());
            activeBackend = "CPU";
        } catch (RuntimeException cpuFailure) {
            if (gpuFailure != null) cpuFailure.addSuppressed(gpuFailure);
            closeEngineQuietly();
            throw cpuFailure;
        }
    }

    private Engine initializeWithBackend(String modelPath, String cachePath, Backend backend) {
        // El perceptor siempre se usa con visión: el codificador vive en el mismo backend.
        Engine candidate = new Engine(new EngineConfig(
                modelPath,
                backend,
                backend,
                null,
                null,
                null,
                cachePath
        ));
        try {
            candidate.initialize();
            return candidate;
        } catch (RuntimeException failure) {
            try {
                candidate.close();
            } catch (RuntimeException closeFailure) {
                failure.addSuppressed(closeFailure);
            }
            throw failure;
        }
    }

    /**
     * Describe una captura en una o dos frases. La llamada es síncrona de forma deliberada:
     * el repositorio la ejecuta en {@code Dispatchers.IO}.
     */
    public synchronized String describe(byte[] imageBytes, String prompt, int maxTokens) {
        if (engine == null || !engine.isInitialized()) {
            throw new IllegalStateException("El perceptor visual no está inicializado.");
        }
        if (imageBytes == null || imageBytes.length == 0) {
            throw new IllegalArgumentException("La captura del perceptor está vacía.");
        }

        String safePrompt = (prompt == null || prompt.trim().isEmpty())
                ? "Describe brevemente lo que muestra esta imagen."
                : prompt;
        if (safePrompt.length() > MAX_PROMPT_CHARS) {
            safePrompt = safePrompt.substring(0, MAX_PROMPT_CHARS);
        }
        int outputBudget = Math.max(
                MIN_OUTPUT_TOKENS,
                Math.min(maxTokens <= 0 ? MAX_OUTPUT_TOKENS : maxTokens, MAX_OUTPUT_TOKENS)
        );

        // Sin instrucción de sistema ni historial: una sola pregunta visual y nada más.
        ConversationConfig config = new ConversationConfig(
                Contents.Companion.of(""),
                Collections.emptyList(),
                Collections.emptyList(),
                new SamplerConfig(20, 0.95, 0.4, 0),
                false,
                Collections.emptyList(),
                Collections.emptyMap(),
                null,
                false,
                Integer.valueOf(outputBudget),
                null,
                false
        );

        Conversation conversation = engine.createConversation(config);
        try {
            Contents request = Contents.Companion.of(
                    new Content.ImageBytes(imageBytes),
                    new Content.Text(safePrompt)
            );
            Message response = conversation.sendMessage(
                    request,
                    Collections.<String, Object>emptyMap(),
                    null,
                    null,
                    null,
                    null,
                    null,
                    null
            );
            String text = extractText(response);
            return text == null ? "" : text.trim();
        } finally {
            conversation.close();
        }
    }

    /** Mismo criterio de extracción que {@link LiteRtLmBridge}: texto final o canal "final". */
    private static String extractText(Message message) {
        if (message == null || message.getContents() == null) return "";
        StringBuilder result = new StringBuilder();
        for (Content content : message.getContents().getContents()) {
            if (content instanceof Content.Text) {
                String text = ((Content.Text) content).getText();
                if (text != null && !text.trim().isEmpty()) {
                    if (result.length() > 0) result.append('\n');
                    result.append(text);
                }
            }
        }
        if (result.length() == 0) {
            Map<String, String> channels = message.getChannels();
            if (channels != null) {
                String answer = channels.get("final");
                if (answer == null) answer = channels.get("answer");
                if (answer != null) result.append(answer);
            }
        }
        return result.toString();
    }

    public synchronized boolean isInitialized() {
        return engine != null && engine.isInitialized();
    }

    public synchronized String getActiveBackend() {
        return activeBackend;
    }

    @Override
    public synchronized void close() {
        closeEngineQuietly();
        activeBackend = "NONE";
    }

    private void closeEngineQuietly() {
        Engine previous = engine;
        engine = null;
        if (previous == null) return;
        try {
            previous.close();
        } catch (RuntimeException ignored) {
            // Cerrar nunca debe impedir liberar la memoria del proceso.
        }
    }
}
