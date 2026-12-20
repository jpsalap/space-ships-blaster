package GameObjects;

public class FrameTimer {
    private static final double FRAME_MS = 1000.0 / 60.0;

    private double elapsedMs;
    private long durationMs;
    private boolean running;

    public FrameTimer() {
        elapsedMs = 0;
        running = false;
    }

    public void run(long durationMs) {
        this.running = true;
        this.durationMs = durationMs;
        this.elapsedMs = 0;
    }

    public void update() {
        if (running) {
            elapsedMs += FRAME_MS;
            if (elapsedMs >= durationMs) {
                running = false;
                elapsedMs = 0;
            }
        }
    }

    public boolean isRunning() {
        return running;
    }
}
