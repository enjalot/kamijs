package origamieditor3d.origami;

import origamieditor3d.resources.ExampleModels;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;

public final class OracleHarness {

    private OracleHarness() {
    }

    public static void main(String[] args) throws Exception {

        Config config = parseArgs(args);
        Origami origami = loadOrigami(config);
        String json = (config.queryPoints.isEmpty() ? exportSnapshots(config, origami) : exportQueries(config, origami))
                + System.lineSeparator();

        if (config.outputPath == null) {
            System.out.print(json);
            return;
        }

        Path output = Paths.get(config.outputPath);
        Path parent = output.getParent();
        if (parent != null) {
            Files.createDirectories(parent);
        }
        Files.write(output, json.getBytes(StandardCharsets.UTF_8));
    }

    private static String exportSnapshots(Config config, Origami source) throws Exception {

        Origami replay = createReplayModel(source);
        ArrayList<int[]> historyStream = source.history_stream();
        StringBuilder json = new StringBuilder(4096);

        json.append("{\n");
        json.append("  \"source\": {\n");
        json.append("    \"kind\": \"").append(config.exampleName == null ? "file" : "example").append("\",\n");
        json.append("    \"value\": ");
        appendJsonString(json, config.exampleName == null ? config.inputPath : normalizeExampleName(config.exampleName));
        json.append(",\n");
        json.append("    \"generation\": ").append(source.generation()).append(",\n");
        json.append("    \"paperType\": ");
        appendJsonString(json, source.papertype().toString());
        json.append(",\n");
        json.append("    \"historySize\": ").append(historyStream.size()).append("\n");
        json.append("  },\n");
        json.append("  \"snapshots\": [\n");

        appendSnapshot(json, replay, 0, "    ");
        for (int index = 0; index < historyStream.size(); index++) {
            json.append(",\n");
            replay.addCommand(historyStream.get(index).clone());
            replay.execute(replay.history_pointer(), 1);
            replay.history_pointer++;
            appendSnapshot(json, replay, index + 1, "    ");
        }

        json.append("\n  ]\n");
        json.append("}");
        return json.toString();
    }

    private static String exportQueries(Config config, Origami source) throws Exception {

        Origami replay = createReplayModel(source);
        ArrayList<int[]> historyStream = source.history_stream();
        int step = Math.max(0,
                Math.min(config.step == null ? historyStream.size() : config.step.intValue(), historyStream.size()));

        for (int index = 0; index < step; index++) {
            replay.addCommand(historyStream.get(index).clone());
            replay.execute(replay.history_pointer(), 1);
            replay.history_pointer++;
        }

        StringBuilder json = new StringBuilder(2048);
        json.append("{\n");
        json.append("  \"source\": {\n");
        json.append("    \"kind\": \"").append(config.exampleName == null ? "file" : "example").append("\",\n");
        json.append("    \"value\": ");
        appendJsonString(json, config.exampleName == null ? config.inputPath : normalizeExampleName(config.exampleName));
        json.append(",\n");
        json.append("    \"generation\": ").append(source.generation()).append(",\n");
        json.append("    \"paperType\": ");
        appendJsonString(json, source.papertype().toString());
        json.append("\n  },\n");
        json.append("  \"step\": ").append(step).append(",\n");
        json.append("  \"historyPointer\": ").append(replay.history_pointer()).append(",\n");
        json.append("  \"queries\": [\n");

        for (int index = 0; index < config.queryPoints.size(); index++) {
            double[] point = config.queryPoints.get(index);
            int polygon = replay.findPolygonContaining(point[0], point[1]);
            double[] image = polygon == -1 ? null : replay.find3dImageOf(point[0], point[1]);

            if (index > 0) {
                json.append(",\n");
            }
            json.append("    {\n");
            json.append("      \"point2d\": ");
            appendPoint(json, point, 2);
            json.append(",\n");
            json.append("      \"polygon\": ").append(polygon).append(",\n");
            json.append("      \"image3d\": ");
            if (image == null) {
                json.append("null");
            }
            else {
                appendPoint(json, image, 3);
            }
            json.append("\n    }");
        }

        json.append("\n  ]\n");
        json.append("}");
        return json.toString();
    }

    private static Origami createReplayModel(Origami source) throws Exception {

        if (source.papertype() == Origami.PaperType.Custom) {
            return source.generation() == 2 ? new OrigamiGen2(source.corners()) : new Origami(source.corners());
        }
        return source.generation() == 2 ? new OrigamiGen2(source.papertype()) : new Origami(source.papertype());
    }

    private static Origami loadOrigami(Config config) throws Exception {

        byte[] bytes = config.exampleName == null
                ? Files.readAllBytes(Paths.get(config.inputPath))
                : readExampleBytes(config.exampleName);
        ByteArrayInputStream stream = new ByteArrayInputStream(bytes);
        stream.mark(bytes.length);
        return OrigamiIO.read_gen2(stream, new int[3]);
    }

    private static byte[] readExampleBytes(String exampleName) throws IOException {

        String resourceName = normalizeExampleName(exampleName);
        ExampleModels models = new ExampleModels();
        InputStream input = models.getFile(resourceName);
        if (input == null) {
            throw new FileNotFoundException("Unknown bundled example: " + resourceName);
        }
        try (InputStream closable = input; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int read;
            while ((read = closable.read(buffer)) != -1) {
                output.write(buffer, 0, read);
            }
            return output.toByteArray();
        }
    }

    private static String normalizeExampleName(String exampleName) {

        String normalized = exampleName.trim().replace('\\', '/');
        if (!normalized.endsWith(".ori")) {
            normalized = normalized + ".ori";
        }
        if (normalized.indexOf('/') == -1) {
            normalized = "examples/" + normalized;
        }
        return normalized;
    }

    private static void appendSnapshot(StringBuilder json, Origami origami, int step, String indent) {

        ArrayList<double[]> vertices2d = origami.vertices2d();
        ArrayList<double[]> vertices3d = origami.vertices();
        ArrayList<ArrayList<Integer>> polygons = origami.polygons();
        ArrayList<Integer> border = origami.border();

        json.append(indent).append("{\n");
        json.append(indent).append("  \"step\": ").append(step).append(",\n");
        json.append(indent).append("  \"vertices2d\": ");
        appendPointList(json, vertices2d, 2);
        json.append(",\n");
        json.append(indent).append("  \"vertices3d\": ");
        appendPointList(json, vertices3d, 3);
        json.append(",\n");
        json.append(indent).append("  \"polygons\": ");
        appendPolygonList(json, polygons);
        json.append(",\n");
        json.append(indent).append("  \"border\": ");
        appendIntegerList(json, border);
        json.append(",\n");
        json.append(indent).append("  \"historyPointer\": ").append(origami.history_pointer()).append(",\n");
        json.append(indent).append("  \"counts\": {\n");
        json.append(indent).append("    \"vertices\": ").append(vertices3d.size()).append(",\n");
        json.append(indent).append("    \"polygons\": ").append(polygons.size()).append("\n");
        json.append(indent).append("  }\n");
        json.append(indent).append("}");
    }

    private static void appendPointList(StringBuilder json, ArrayList<double[]> points, int dimensions) {

        json.append('[');
        for (int index = 0; index < points.size(); index++) {
            if (index > 0) {
                json.append(',');
            }
            appendPoint(json, points.get(index), dimensions);
        }
        json.append(']');
    }

    private static void appendPoint(StringBuilder json, double[] point, int dimensions) {

        json.append('[');
        for (int index = 0; index < dimensions; index++) {
            if (index > 0) {
                json.append(',');
            }
            double value = index < point.length ? point[index] : 0d;
            json.append(formatNumber(value));
        }
        json.append(']');
    }

    private static void appendPolygonList(StringBuilder json, ArrayList<ArrayList<Integer>> polygons) {

        json.append('[');
        for (int index = 0; index < polygons.size(); index++) {
            if (index > 0) {
                json.append(',');
            }
            appendIntegerList(json, polygons.get(index));
        }
        json.append(']');
    }

    private static void appendIntegerList(StringBuilder json, ArrayList<Integer> values) {

        json.append('[');
        for (int index = 0; index < values.size(); index++) {
            if (index > 0) {
                json.append(',');
            }
            json.append(values.get(index).intValue());
        }
        json.append(']');
    }

    private static String formatNumber(double value) {

        double normalized = value == 0d ? 0d : value;
        return BigDecimal.valueOf(normalized).stripTrailingZeros().toPlainString();
    }

    private static void appendJsonString(StringBuilder json, String value) {

        json.append('"');
        for (int index = 0; index < value.length(); index++) {
            char character = value.charAt(index);
            switch (character) {
                case '\\':
                    json.append("\\\\");
                    break;
                case '"':
                    json.append("\\\"");
                    break;
                case '\n':
                    json.append("\\n");
                    break;
                case '\r':
                    json.append("\\r");
                    break;
                case '\t':
                    json.append("\\t");
                    break;
                default:
                    if (character < 0x20) {
                        json.append(String.format("\\u%04x", (int) character));
                    }
                    else {
                        json.append(character);
                    }
                    break;
            }
        }
        json.append('"');
    }

    private static Config parseArgs(String[] args) {

        Config config = new Config();
        for (int index = 0; index < args.length; index++) {
            String arg = args[index];
            if ("--example".equals(arg)) {
                config.exampleName = nextValue(args, ++index, arg);
            }
            else if ("--input".equals(arg)) {
                config.inputPath = nextValue(args, ++index, arg);
            }
            else if ("--output".equals(arg)) {
                config.outputPath = nextValue(args, ++index, arg);
            }
            else if ("--step".equals(arg)) {
                config.step = Integer.valueOf(nextValue(args, ++index, arg));
            }
            else if ("--query2d".equals(arg)) {
                config.queryPoints.add(new double[] {
                        Double.parseDouble(nextValue(args, ++index, arg)),
                        Double.parseDouble(nextValue(args, ++index, arg))
                });
            }
            else if ("--help".equals(arg) || "-h".equals(arg)) {
                throw new IllegalArgumentException(usage());
            }
            else {
                throw new IllegalArgumentException("Unknown argument: " + arg + System.lineSeparator() + usage());
            }
        }

        if ((config.exampleName == null) == (config.inputPath == null)) {
            throw new IllegalArgumentException("Specify exactly one of --example or --input." + System.lineSeparator()
                    + usage());
        }

        return config;
    }

    private static String nextValue(String[] args, int index, String flag) {

        if (index >= args.length) {
            throw new IllegalArgumentException("Missing value for " + flag + System.lineSeparator() + usage());
        }
        return args[index];
    }

    private static String usage() {

        return "Usage: OracleHarness (--example <name>|--input <path>) [--output <path>] [--step <n>] [--query2d <x> <y>]...";
    }

    private static final class Config {
        private String exampleName;
        private String inputPath;
        private String outputPath;
        private Integer step;
        private final ArrayList<double[]> queryPoints = new ArrayList<>();
    }
}