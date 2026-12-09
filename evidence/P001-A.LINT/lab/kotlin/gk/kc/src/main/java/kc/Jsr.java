package kc;

import javax.annotation.ParametersAreNonnullByDefault;

@ParametersAreNonnullByDefault
public final class Jsr {
    private Jsr() {}

    public static int len(String s) {
        return s.length();
    }
}
