package com.example.marionettassistant.localengine;

import com.google.ai.edge.litertlm.Backend;
import com.google.ai.edge.litertlm.Content;
import com.google.ai.edge.litertlm.Contents;
import com.google.ai.edge.litertlm.Conversation;
import com.google.ai.edge.litertlm.ConversationConfig;
import com.google.ai.edge.litertlm.Engine;
import com.google.ai.edge.litertlm.EngineConfig;
import com.google.ai.edge.litertlm.Message;
import com.google.ai.edge.litertlm.OpenApiTool;
import com.google.ai.edge.litertlm.SamplerConfig;
import com.google.ai.edge.litertlm.ToolKt;
import com.google.ai.edge.litertlm.ToolProvider;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CancellationException;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Encapsula las clases Kotlin de LiteRT-LM detrás de una API Java para el módulo
 * principal. Este módulo contiene solo Java.
 */
public final class LiteRtLmBridge implements AutoCloseable {
    private static final int MAX_HISTORY_MESSAGES = 12;
    private static final int MAX_HISTORY_MESSAGE_CHARS = 1_600;
    private static final int MAX_SYSTEM_PROMPT_CHARS = 10_000;
    private static final int MAX_TOOL_SCHEMA_CHARS = 8_000;
    private static final int MAX_TOOL_ARGUMENT_CHARS = 4_000;
    private static final int MAX_TOOL_OUTPUT_CHARS = 4_000;

    private static final Set<String> ALLOWED_LOCAL_TOOLS;
    static {
        Set<String> allowed = new HashSet<>();
        allowed.add("search_local_memory");
        allowed.add("search_conversation");
        allowed.add("get_local_datetime");
        allowed.add("save_note");
        allowed.add("open_allowed_app");
        ALLOWED_LOCAL_TOOLS = Collections.unmodifiableSet(allowed);
    }

    private Engine engine;
    private String activeBackend = "NONE";
    private boolean visionEnabled;

    public synchronized void initialize(String modelPath, String cachePath, boolean preferGpu) {
        initialize(modelPath, cachePath, preferGpu, false);
    }

    /** Inicializa la ruta multimodal solo cuando una consulta local necesita una imagen. */
    public synchronized void initialize(
            String modelPath,
            String cachePath,
            boolean preferGpu,
            boolean enableVision
    ) {
        if (engine != null && engine.isInitialized() && (!enableVision || visionEnabled)) return;
        closeEngineQuietly();

        RuntimeException gpuFailure = null;
        if (preferGpu) {
            try {
                engine = initializeWithBackend(modelPath, cachePath, new Backend.GPU(), enableVision);
                activeBackend = enableVision ? "GPU+VISION" : "GPU";
                visionEnabled = enableVision;
                return;
            } catch (RuntimeException failure) {
                gpuFailure = failure;
                closeEngineQuietly();
            }
        }

        try {
            engine = initializeWithBackend(modelPath, cachePath, new Backend.CPU(), enableVision);
            activeBackend = enableVision ? "CPU+VISION" : "CPU";
            visionEnabled = enableVision;
        } catch (RuntimeException cpuFailure) {
            if (gpuFailure != null) cpuFailure.addSuppressed(gpuFailure);
            closeEngineQuietly();
            throw cpuFailure;
        }
    }

    private Engine initializeWithBackend(
            String modelPath,
            String cachePath,
            Backend backend,
            boolean enableVision
    ) {
        Engine candidate = new Engine(new EngineConfig(
                modelPath,
                backend,
                enableVision ? backend : null,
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

    /** Generación síncrona intencional: la app la invoca en Dispatchers.IO. */
    public synchronized String generate(
            String systemInstruction,
            List<String> historyRoles,
            List<String> historyContents,
            String userMessage,
            List<String> toolSchemas,
            LocalToolDispatcher dispatcher,
            int maxToolCalls,
            int maxOutputTokens
    ) {
        if (engine == null || !engine.isInitialized()) {
            throw new IllegalStateException("LiteRT-LM todavía no está inicializado.");
        }
        if (userMessage == null || userMessage.trim().isEmpty()) {
            throw new IllegalArgumentException("El mensaje local está vacío.");
        }
        String safeSystem = systemInstruction == null
                ? ""
                : systemInstruction.substring(0, Math.min(systemInstruction.length(), MAX_SYSTEM_PROMPT_CHARS));

        List<Message> initialMessages = createHistory(historyRoles, historyContents);
        List<ToolProvider> providers = createToolProviders(toolSchemas, dispatcher, maxToolCalls);
        boolean hasTools = !providers.isEmpty() && dispatcher != null && maxToolCalls > 0;
        int outputBudget = Math.max(32, Math.min(maxOutputTokens, 1_024));

        // LiteRT-LM mantiene la instrucción de sistema separada de initialMessages;
        // el recorte del historial nunca puede eliminar la persona.
        ConversationConfig config = new ConversationConfig(
                Contents.Companion.of(safeSystem),
                initialMessages,
                providers,
                new SamplerConfig(40, 0.95, 0.6, 0),
                hasTools,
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
            Message response = conversation.sendMessage(
                    userMessage,
                    Collections.<String, Object>emptyMap(),
                    null,
                    null,
                    null,
                    null,
                    null,
                    null
            );
            String text = extractText(response);
            if (text.trim().isEmpty()) {
                throw new IllegalStateException("LiteRT-LM no devolvió texto final.");
            }
            return text.trim();
        } finally {
            conversation.close();
        }
    }

    /**
     * Analiza una captura sin historial ni herramientas y sin persistir el contenido.
     * La imagen se entrega directamente al motor multimodal local.
     */
    public synchronized String generateWithImage(
            String systemInstruction,
            String userMessage,
            byte[] imageBytes,
            int maxOutputTokens
    ) {
        if (engine == null || !engine.isInitialized()) {
            throw new IllegalStateException("LiteRT-LM todavía no está inicializado.");
        }
        if (!visionEnabled) {
            throw new IllegalStateException("El motor local no fue inicializado con visión.");
        }
        if (userMessage == null || userMessage.trim().isEmpty()) {
            throw new IllegalArgumentException("La pregunta sobre la pantalla está vacía.");
        }
        if (imageBytes == null || imageBytes.length == 0) {
            throw new IllegalArgumentException("La captura local está vacía.");
        }

        String safeSystem = systemInstruction == null
                ? ""
                : systemInstruction.substring(0, Math.min(systemInstruction.length(), MAX_SYSTEM_PROMPT_CHARS));
        String safeQuestion = userMessage.substring(0, Math.min(userMessage.length(), 1_200));
        int outputBudget = Math.max(32, Math.min(maxOutputTokens, 512));
        // En análisis de pantalla, la instrucción también va separada y no se crea historial.
        ConversationConfig config = new ConversationConfig(
                Contents.Companion.of(safeSystem),
                Collections.emptyList(),
                Collections.emptyList(),
                new SamplerConfig(40, 0.95, 0.6, 0),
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
                    new Content.Text(safeQuestion)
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
            if (text.trim().isEmpty()) {
                throw new IllegalStateException("Gemma no devolvió texto final para la captura local.");
            }
            return text.trim();
        } finally {
            conversation.close();
        }
    }

    public synchronized String getActiveBackend() {
        return activeBackend;
    }

    public synchronized boolean isInitialized() {
        return engine != null && engine.isInitialized();
    }

    public synchronized boolean isVisionEnabled() {
        return engine != null && engine.isInitialized() && visionEnabled;
    }

    @Override
    public synchronized void close() {
        closeEngineQuietly();
        activeBackend = "NONE";
    }

    private void closeEngineQuietly() {
        Engine previous = engine;
        engine = null;
        visionEnabled = false;
        activeBackend = "NONE";
        if (previous != null) {
            try {
                previous.close();
            } catch (RuntimeException ignored) {
                // La liberación ya no es recuperable; no se registra contenido del modelo.
            }
        }
    }

    private List<Message> createHistory(List<String> roles, List<String> contents) {
        if (roles == null || contents == null) return Collections.emptyList();
        int count = Math.min(roles.size(), contents.size());
        int start = Math.max(0, count - MAX_HISTORY_MESSAGES);
        List<Message> messages = new ArrayList<>();
        for (int i = start; i < count; i++) {
            String role = roles.get(i);
            String content = contents.get(i);
            if (content == null || content.trim().isEmpty()) continue;
            String bounded = content.substring(0, Math.min(content.length(), MAX_HISTORY_MESSAGE_CHARS));
            if ("USER".equals(role)) {
                messages.add(Message.Companion.user(bounded));
            } else if ("MARIONETT".equals(role) || "MODEL".equals(role)) {
                messages.add(Message.Companion.model(bounded));
            }
        }
        return messages;
    }

    private List<ToolProvider> createToolProviders(
            List<String> schemas,
            LocalToolDispatcher dispatcher,
            int maxToolCalls
    ) {
        if (schemas == null || schemas.isEmpty() || dispatcher == null || maxToolCalls <= 0) {
            return Collections.emptyList();
        }
        final AtomicInteger executed = new AtomicInteger(0);
        List<ToolProvider> providers = new ArrayList<>();
        for (String rawSchema : schemas) {
            if (rawSchema == null || rawSchema.length() > MAX_TOOL_SCHEMA_CHARS) continue;
            try {
                final JSONObject schema = new JSONObject(rawSchema);
                final String name = schema.optString("name", "").trim();
                if (!ALLOWED_LOCAL_TOOLS.contains(name)) continue;
                providers.add(ToolKt.tool(new OpenApiTool() {
                    @Override
                    public String getToolDescriptionJsonString() {
                        return schema.toString();
                    }

                    @Override
                    public String execute(String paramsJson) {
                        if (paramsJson == null || paramsJson.length() > MAX_TOOL_ARGUMENT_CHARS) {
                            return toolError("Los argumentos superan el límite permitido.");
                        }
                        if (executed.incrementAndGet() > maxToolCalls) {
                            return toolError("Se alcanzó el límite de herramientas de este turno.");
                        }
                        try {
                            String result = dispatcher.execute(name, paramsJson);
                            if (result == null || result.length() > MAX_TOOL_OUTPUT_CHARS) {
                                return toolError("El resultado local superó el límite y fue omitido.");
                            }
                            return result;
                        } catch (CancellationException cancelled) {
                            throw cancelled;
                        } catch (RuntimeException failure) {
                            return toolError("No se pudo completar la herramienta local.");
                        }
                    }
                }));
            } catch (JSONException ignored) {
                // Se omite un esquema malformado; nunca se interpreta texto del modelo como esquema.
            }
        }
        return providers;
    }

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

    private static String toolError(String message) {
        try {
            return new JSONObject()
                    .put("ok", false)
                    .put("error", message)
                    .toString();
        } catch (JSONException ignored) {
            return "{\"ok\":false,\"error\":\"No se pudo completar la herramienta local.\"}";
        }
    }
}
