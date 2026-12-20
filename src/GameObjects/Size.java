package GameObjects;

import graphics.Assets;
import java.awt.image.BufferedImage;

public enum Size {
    BIG(2, Assets.met_m),
    MED(2, Assets.met_s),
    SMALL(2, Assets.met_t),
    TINY(0, null);

    public final int fragmentCount;
    public final BufferedImage[] textures;

    Size(int fragmentCount, BufferedImage[] textures) {
        this.fragmentCount = fragmentCount;
        this.textures = textures;
    }
}
