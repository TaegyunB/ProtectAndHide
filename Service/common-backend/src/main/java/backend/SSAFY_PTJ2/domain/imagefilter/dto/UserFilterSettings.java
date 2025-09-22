package backend.SSAFY_PTJ2.domain.imagefilter.dto;

import backend.SSAFY_PTJ2.domain.imagefilter.Labels;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.Set;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class UserFilterSettings {
    private String sessionId;
    private Set<Labels> enabledFilters;

    public boolean shouldFilter(Labels label) {
        return enabledFilters != null && enabledFilters.contains(label);
    }
}