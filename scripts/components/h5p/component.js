/**
 * h5p component — browser side.
 * Mounts an H5P content package via h5p-standalone and bridges its xAPI
 * completion events into the SandboxAPI interaction-gating protocol, without
 * ever touching SCORM/window.API — runtime.js's SCORM wrapper stays the sole
 * reporter (see engine-v2 plan, "H5P integration mechanics").
 *
 * Phase 0 note: gates on the first xAPI event carrying a result (verb
 * "answered"/"completed"/"interacted", or result.completion === true). The
 * exact verb differs per H5P content type — Phase 3 hardens this into a
 * proper per-content-type verb map; this is deliberately permissive for now.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['h5p'] = {
  mount: function (container, data, api) {
    var el = document.getElementById(data.containerId);
    if (!el) return;

    var interactionId = data.containerId;
    var marked = false;

    api.configureInteractions([interactionId], { lockNextUntilComplete: true });

    var options = {
      h5pJsonPath: data.h5pJsonPath,
      frameJs: data.frameJs,
      frameCss: data.frameCss,
    };

    new window.H5PStandalone.H5P(el, options).then(function () {
      window.H5P.externalDispatcher.on('xAPI', function (event) {
        if (marked) return;
        var stmt = event && event.data && event.data.statement;
        if (!stmt) return;
        var verbId = (stmt.verb && stmt.verb.id) || '';
        var verbName = /\/([a-z]+)$/i.exec(verbId);
        var verb = verbName ? verbName[1].toLowerCase() : '';
        var completed = (stmt.result && stmt.result.completion === true) ||
          verb === 'answered' || verb === 'completed' || verb === 'interacted';
        if (!completed) return;
        marked = true;
        api.markInteraction(interactionId);
      });
    }).catch(function (err) {
      // Fail open rather than permanently locking Next on a broken package.
      console.error('h5p component failed to load:', err);
      api.markInteraction(interactionId);
    });
  }
};
