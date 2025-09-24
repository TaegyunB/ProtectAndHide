package backend.SSAFY_PTJ2.infrastructure.ai.converter;

import backend.SSAFY_PTJ2.domain.textfilter.TextLabels;
import backend.SSAFY_PTJ2.domain.textfilter.converter.TextAnalysisConverter;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAIResponse;
import org.springframework.stereotype.Component;

import java.util.*;

@Component
public class TextAnalysisConverterImpl implements TextAnalysisConverter {

    @Override
    public List<ElementSpanResult> convert(TextAIResponse response) {
        if (response == null || response.getResult() == null) return List.of();
        var infos = response.getResult().getBlurredTextsInfo();
        if (infos == null) return List.of();

        List<ElementSpanResult> out = new ArrayList<>();
        for (var bi : infos) {
            List<ElementSpanResult.Span> spans = new ArrayList<>();
            if (bi.getFilteredIndexes() != null) {
                for (var fi : bi.getFilteredIndexes()) {
                    // detectedLabels → 표준 라벨 목록
                    List<TextLabels> labels = Optional.ofNullable(fi.getDetectedLabels())
                            .orElseGet(List::of)
                            .stream().map(this::map).toList();

                    // confidence(Map<String,Double>) → Map<TextLabels,Double>
                    Map<TextLabels, Double> conf = new HashMap<>();
                    if (fi.getConfidence() != null) {
                        for (var e : fi.getConfidence().entrySet()) {
                            conf.put(map(e.getKey()), e.getValue());
                        }
                    }

                    spans.add(new ElementSpanResult.Span(
                            fi.getSIdx(), fi.getEIdx(), labels, conf));
                }
            }
            out.add(new ElementSpanResult(bi.getElementId(), spans));
        }
        return out;
    }

    private TextLabels map(String raw) {
        if (raw == null) return TextLabels.CLEAN;
        return switch (raw.trim().toUpperCase()) {
            case "IN", "INSULT" -> TextLabels.INSULT;
            case "VI", "VIOLENCE" -> TextLabels.VIOLENCE;
            case "SE", "SEXUAL" -> TextLabels.SEXUAL;
            case "AD", "ADVERTISEMENT" -> TextLabels.AD;
            case "PO", "POLITICS" -> TextLabels.POLITICS;
            case "CLEAN", "NORMAL" -> TextLabels.CLEAN;
            default -> TextLabels.CLEAN;
        };
    }

}
