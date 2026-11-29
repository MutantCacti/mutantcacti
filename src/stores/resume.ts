// The résumé, as HTML. Copied from the "Resume" Google Doc (25 Nov 2026) without the phone number and home address.
// Next: fetch the doc's HTML export here and clean it the same way, so edits in Drive reach the site without a deploy.
// Links to /<name> point at the matching project page.

export const resume = `
<h2 id="cv-name">Maxence Morel Dierckx</h2>
<p class="contact">mutantcacti@gmail.com</p>
<p class="contact"><a href="https://mutantcacti.com">mutantcacti.com</a> • <a href="https://github.com/MutantCacti">github.com/MutantCacti</a> • <a href="https://linkedin.com/in/moreldierckxm">linkedin.com/in/moreldierckxm</a></p>
<p class="lead">Research interests: efficient and edge machine learning, optimisation, evolutionary architecture search, biologically inspired intelligence, pipelining and parallelisation, AI safety.</p>

<h3>EDUCATION</h3>
<div class="job"><b>University of St Andrews, Scotland - BSc (Hons) Computer Science</b><span>JUNE 2027</span></div>
<p>Relevant coursework: Computational Complexity, Advanced Programming Projects, Operating Systems, Databases, Artificial Intelligence, Signal Processing, Computer Graphics.</p>
<div class="job"><b>Dulwich College, Singapore - IB Diploma</b><span>JULY 2023</span></div>
<p>41/45 IB. Subjects: HL: Computer Science, Math AA, Physics. SL: Economics, English, Spanish.</p>

<h3>RESEARCH</h3>
<div class="job"><b>Research Intern, Scottish Oceans Institute (StARIS Prize)</b><span>FEBRUARY 2026 - PRESENT</span></div>
<p>Designed <a href="/rotateai-pipelines">a model-free orientation pipeline</a> that cut estimated power on STM32U microcontrollers ~1,500 times (269 to 0.18 µW) and halved mean orientation error (11.8° to 5.1°) versus previous best transformer model. Built <a href="/rotateai-simulator">Python whale tag simulator</a> to evaluate ML feasibility on low-power hardware for the Sea Mammal Research Unit. Compressed and optimised sensor inference cycle in C++ with LiteRT Micro.</p>
<div class="job"><b>Senior Honours Project, University of St Andrews</b><span>SEPTEMBER 2026 – PRESENT</span></div>
<p>Write <a href="/nand-evolver">“Evolutionary Topology Search in Stateful Logic Gate Networks,”</a> supervised by Professor Christopher Jefferson. Design credit-assignment ML architecture for NAND graphs under selection, targeting resource-constrained hardware. Reliably solved XOR, multiplexer and timing tasks (100% on 10+ seeds), scaling to 6-bit parity and 11-bit MUX; targeting MNIST.</p>

<h3>EMPLOYMENT</h3>
<div class="job"><b>Residential Assistant, IELLI</b><span>JUNE – AUGUST 2026</span></div>
<p>Mentored 22 students aged 16-18 at a University of St Andrews summer school. Developed <a href="/roll-call">a web app automating nightly roll call</a> for safety of students.</p>

<h3>VOLUNTEERING</h3>
<div class="job"><b>Code Club Tutor, Canongate Primary School</b><span>OCTOBER 2025 – PRESENT</span></div>
<p>One of two teaching 13 primary school pupils aged 10-11 once a week. Deliver coding exercises for children using MakeCode, micro:bit, and Scratch.</p>

<h3>EXTRACURRICULAR</h3>
<div class="job"><b>Co-Founder &amp; President, <a href="/standrewsvcs">Volunteer Code Society</a></b><span>SEPTEMBER 2025 – PRESENT</span></div>
<p>Founded to lead student volunteers coding for our community. Manage two teams (total 40) making citizen-science projects. Project lead on <a href="/mitespotter-api">Mitespotter</a>, crowdsourcing a new dataset for training computer vision to automate parasite detection in apiculture. Technical lead on <a href="/koolskools-website">Koolskools</a>, designing a website and content strategy for a fairtrade clothing supplier.</p>
<div class="job"><b>Treasurer, St Andrews Baking Society</b><span>AUGUST 2025 – PRESENT</span></div>
<p>Finance a society of 100+ members. Recovered £800 made inaccessible by previous Committee.</p>
<div class="job"><b>Organiser, <a href="/gamejam">St Andrews Game Jam</a></b><span>SEPTEMBER 2026</span></div>
<p>Solo-organised a weeklong game jam with 30 developers, 7 submissions, £170 sponsored prize pool.</p>

<h3>SKILLS</h3>
<p><b>Programming Languages:</b> C, C++, C#, Python, Java, TypeScript (React, Hono), SQL, PHP, bash.</p>
<p><b>Developer Tools:</b> Linux, SLURM, PyTorch, LiteRT Micro, llamafile, Cloudflare (+wrangler), MATLAB.</p>
<p><b>Languages:</b> English (native), French (native), Spanish (intermediate), Flemish (beginner).</p>
  
`
