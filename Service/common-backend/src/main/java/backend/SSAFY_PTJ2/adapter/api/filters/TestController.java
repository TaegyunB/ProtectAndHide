package backend.SSAFY_PTJ2.adapter.api.filters;

import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterSettings;
import backend.SSAFY_PTJ2.domain.imagefilter.service.SessionFilterService;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextFilterSettings;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/test")
@RequiredArgsConstructor
public class TestController {

    private final SessionFilterService sessionFilterService;

    @GetMapping("/filter/image/{sessionId}")
    public ImageFilterSettings getImageFilter(@PathVariable String sessionId) {
        return sessionFilterService.getImageFilterSettings(sessionId);
    }

    @GetMapping("/filter/text/{sessionId}")
    public TextFilterSettings getTextFilter(@PathVariable String sessionId) {
        return sessionFilterService.getTextFilterSettings(sessionId);
    }
}
