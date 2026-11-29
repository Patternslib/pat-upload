import Pattern from "./pat-upload";
import events from "@patternslib/patternslib/src/core/events";
import utils from "@patternslib/patternslib/src/core/utils";
import { jest } from "@jest/globals";

describe("pat-upload", () => {
    afterEach(() => {
        document.body.innerHTML = "";
        jest.restoreAllMocks();
    });

    it("is initialized correctly", async () => {
        document.body.innerHTML = `<fieldset class="pat-upload" />`;
        const el = document.querySelector(".pat-upload");

        const instance = new Pattern(el);
        await events.await_pattern_init(instance);

        expect(document.body.querySelectorAll(".upload-area").length).toBe(1);
        expect(el.classList.contains("upload")).toBe(true);
        expect(el.querySelector(".dz-message").textContent.trim()).toBe(
            "Drop files here…",
        );

        expect(instance.dropzone).toBeTruthy();
        expect(instance.dropzone.element).toBe(el.querySelector(".upload-area"));
        expect(instance.dropzone.options.url).toBe(window.location.href);
        expect(instance.dropzone.options.uploadMultiple).toBe(true);
        expect(instance.dropzone.options.clickable).toBe(true);
        expect(instance.dropzone.options.maxFilesize).toBe(99999999);
        expect(instance.dropzone.options.previewsContainer).toBe(
            el.querySelector(".previews"),
        );
        expect(instance.template_preview).toContain("dz-preview");
        expect(instance.dropzone.options.previewTemplate).toContain("dz-preview");
    });

    it("supports pattern options", async () => {
        document.body.innerHTML = `
            <fieldset
                class="pat-upload"
                data-pat-upload='
                    url: /upload;
                    class-name: my-upload;
                    label: Drop it;
                    ajax-upload: false;
                    clickable: false;
                    concurrent-uploads: single;
                    headers: {"X-Test": "okay"}
                '
            />
        `;
        const el = document.querySelector(".pat-upload");

        const instance = new Pattern(el);
        await events.await_pattern_init(instance);

        expect(el.classList.contains("my-upload")).toBe(true);
        expect(el.querySelector(".dz-message").textContent.trim()).toBe("Drop it");
        expect(el.querySelector(".fallback")).toBeFalsy();

        expect(instance.dropzone.options.url).toBe("/upload");
        expect(instance.dropzone.options.uploadMultiple).toBe(false);
        expect(instance.dropzone.options.clickable).toBe(false);
        expect(instance.dropzone.options.headers).toEqual({ "X-Test": "okay" });
    });

    it("uses the form action as URL", async () => {
        document.body.innerHTML = `
            <form action="/form-upload">
                <fieldset class="pat-upload" />
            </form>
        `;
        const el = document.querySelector(".pat-upload");

        const instance = new Pattern(el);
        await events.await_pattern_init(instance);

        expect(instance.dropzone.options.url).toBe("/form-upload");
    });

    it("refreshes the injection form after all uploads are complete", async () => {
        document.body.innerHTML = `
            <form action="/form-upload" class="pat-inject">
                <fieldset class="pat-upload" data-pat-upload="post-upload: false" />
            </form>
        `;
        const form = document.querySelector("form");
        const el = document.querySelector(".pat-upload");

        const instance = new Pattern(el);
        await events.await_pattern_init(instance);

        const submit_handler = jest.fn((e) => e.preventDefault());
        form.addEventListener("submit", submit_handler);

        instance.dropzone.files = [{ status: "success" }, { status: "uploading" }];
        instance.dropzone.emit("complete", instance.dropzone.files[0]);
        expect(submit_handler).not.toHaveBeenCalled();

        instance.dropzone.files[1].status = "success";
        instance.dropzone.emit("complete", instance.dropzone.files[1]);
        expect(submit_handler).toHaveBeenCalledTimes(1);
    });

    it("destroys the Dropzone instance on destroy", async () => {
        document.body.innerHTML = `<fieldset class="pat-upload" />`;
        const el = document.querySelector(".pat-upload");

        const instance = new Pattern(el);
        await events.await_pattern_init(instance);

        const dropzone = instance.dropzone;
        const spy_destroy = jest.spyOn(dropzone, "destroy");
        const { default: Dropzone } = await import("dropzone");
        expect(Dropzone.instances.includes(dropzone)).toBe(true);
        // The hidden file input for clickable dropzones.
        expect(dropzone.hiddenFileInput).toBeTruthy();
        expect(dropzone.hiddenFileInput.isConnected).toBe(true);
        const hidden_file_input = dropzone.hiddenFileInput;

        instance.destroy();
        await utils.timeout(1);

        expect(spy_destroy).toHaveBeenCalledTimes(1);
        expect(instance.dropzone).toBe(null);
        expect(Dropzone.instances.includes(dropzone)).toBe(false);
        expect(hidden_file_input.isConnected).toBe(false);
        expect(el["pattern-upload"]).toBeUndefined();
    });
    it("does not create the Dropzone instance when destroyed while loading", async () => {
        document.body.innerHTML = `<fieldset class="pat-upload" />`;
        const el = document.querySelector(".pat-upload");
        const { default: Dropzone } = await import("dropzone");
        const instances_before = Dropzone.instances.length;

        // Resolves when the pattern was initialized or not initialized.
        // Patternslib 9.12 does not initialize patterns which were destroyed
        // before init.
        const done = Promise.race([
            events.await_event(el, "init.upload.patterns"),
            events.await_event(el, "not-init.upload.patterns"),
        ]);
        const instance = new Pattern(el);
        // Emulate a destroy while the dependencies are loading. BasePattern
        // sets this flag in destroy() since Patternslib 9.12.
        instance.destroyed = true;
        await done;

        expect(instance.dropzone).toBeFalsy();
        expect(Dropzone.instances.length).toBe(instances_before);
        expect(el.querySelector(".upload-area")).toBe(null);
    });
});
