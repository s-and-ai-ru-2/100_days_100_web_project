/**
 * Text-rendering companion for public/Personal_website.
 *
 * Contract: project titles and descriptions are PLAIN TEXT. They are written
 * with textContent only (never innerHTML / insertAdjacentHTML / document.write),
 * so a value like `<img src=x onerror=alert(1)>` is displayed literally and
 * creates no element and runs no handler. Rich HTML in cards is not supported.
 */
(function () {
    "use strict";

    // Fixture data, as it might come from a JSON file or an API.
    const FIXTURE_PROJECTS = [
        {
            title: "Northern Lights Chronicles",
            description: "A photo series capturing the stunning auroras in Iceland.",
        },
        {
            title: 'Tags & <b>bold</b> claims',
            description: 'Fixture text with markup: <img src=x onerror="window.__fixtureInjected=true">',
        },
    ];

    const container = document.getElementById("projects-container");
    const form = document.getElementById("projectForm");
    const titleInput = document.getElementById("projectTitle");
    const descriptionInput = document.getElementById("projectDescription");
    const status = document.getElementById("formStatus");

    /** Build one card exactly like the static cards on the portfolio page. */
    function createProjectCard(project) {
        const card = document.createElement("article");
        card.className = "project-card";

        const heading = document.createElement("h3");
        heading.textContent = String(project.title);

        const text = document.createElement("p");
        text.textContent = String(project.description || "");

        card.append(heading, text);
        return card;
    }

    function renderProjects(projects) {
        container.replaceChildren(...projects.map(createProjectCard));
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const title = titleInput.value.trim();
        if (!title) {
            status.textContent = "Please enter a project title.";
            titleInput.focus();
            return;
        }
        container.append(createProjectCard({ title, description: descriptionInput.value.trim() }));
        status.textContent = "Added: " + title;
        form.reset();
    });

    renderProjects(FIXTURE_PROJECTS);
})();
