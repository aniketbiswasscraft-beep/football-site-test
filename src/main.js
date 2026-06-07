import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// Register GSAP ScrollTrigger
gsap.registerPlugin(ScrollTrigger);

// Variables
let ball = null;
let baseScale = 1;
let ballLoaded = false;
let currentSection = 'hero';
let isDragging = false;
let pointerDown = false;
let prevMouse = { x: 0, y: 0 };
let velocity = { x: 0, y: 0 };

const BASE_SPEED = 0.0025;
let autoVel = {
  x: (Math.random() - 0.5) * 0.002,
  y: BASE_SPEED + Math.random() * 0.0015,
};

// Waypoints
const BALL_SCALE = 0.95;
const FOOTER_SCALE = 0.48;
const SECTIONS = {
  hero:   { x:  0.5,  y: -0.45, z:  0,    scale: BALL_SCALE   },
  stats:  { x:  2.2,  y:  0.0,  z:  0,    scale: BALL_SCALE   },
  how:    { x: -2.2,  y:  0.0,  z:  0,    scale: BALL_SCALE   },
  footer: { x:  2.5,  y: -1.3,  z: -2.0,  scale: FOOTER_SCALE },
};

// Progress Trackers
let progressHeroToStats = 0;
let progressStatsToHow = 0;
let progressHowToFooter = 0;

// Setup Scene, Camera, Renderer
const canvas = document.getElementById('hero-canvas');
canvas.style.zIndex = '6';
const scene = new THREE.Scene();

const aspect = window.innerWidth / window.innerHeight;
const camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 1000);
camera.position.set(0, 0, 5.5);

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.64;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Environment (reflections)
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const roomEnv = new RoomEnvironment(renderer);
scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;

// Lighting
const ambientLight = new THREE.AmbientLight(0xfff0dd, 0.55);
scene.add(ambientLight);

const dirLight1 = new THREE.DirectionalLight(0xffeedd, 1.6);
dirLight1.position.set(-2, 4, 5);
scene.add(dirLight1);

const dirLight2 = new THREE.DirectionalLight(0xf5e8d0, 0.35);
dirLight2.position.set(4, 1, -2);
scene.add(dirLight2);

const hemiLight = new THREE.HemisphereLight(0xfff0dd, 0xcfc0ae, 0.4);
hemiLight.position.set(0, 50, 0);
scene.add(hemiLight);

// Load GLTF / Draco Model
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);

loader.load('/models/football.glb', (gltf) => {
  ball = gltf.scene;
  
  // Center the model
  const box = new THREE.Box3().setFromObject(ball);
  const center = new THREE.Vector3();
  box.getCenter(center);
  ball.position.sub(center);
  
  // Normalize scale so ball's longest axis = 2.4 units
  const size = new THREE.Vector3();
  box.getSize(size);
  baseScale = 2.4 / Math.max(size.x, size.y, size.z);
  
  // Set initial position and scale
  ball.scale.setScalar(baseScale * SECTIONS.hero.scale);
  ball.position.set(SECTIONS.hero.x, SECTIONS.hero.y, SECTIONS.hero.z);
  
  // Material overrides — leather, scuffed, gritty street texture finish
  ball.traverse((child) => {
    if (child.isMesh && child.material) {
      const m = child.material;
      m.envMapIntensity = 0.2;
      if (m.roughness !== undefined) {
        m.roughness = Math.min(1.0, Math.max(0.78, (m.roughness ?? 0.5) * 1.4));
      }
      if (m.metalness !== undefined) {
        m.metalness = 0.05;
      }
      if (m.color) {
        m.color.multiplyScalar(0.72);
      }
      m.needsUpdate = true;
    }
  });
  
  scene.add(ball);
  ballLoaded = true;
  ballEntrance();
}, undefined, (error) => {
  console.error('An error happened while loading the 3D model:', error);
});

// Entrance Animation (one-time scale up and slide up)
function ballEntrance() {
  gsap.set(ball.scale, { 
    x: baseScale * SECTIONS.hero.scale * 0.25, 
    y: baseScale * SECTIONS.hero.scale * 0.25, 
    z: baseScale * SECTIONS.hero.scale * 0.25 
  });
  gsap.set(ball.position, { y: SECTIONS.hero.y - 0.8 });
  
  gsap.to(ball.scale, {
    x: baseScale * SECTIONS.hero.scale,
    y: baseScale * SECTIONS.hero.scale,
    z: baseScale * SECTIONS.hero.scale,
    duration: 1.3,
    delay: 0.5,
    ease: 'expo.out'
  });
  
  gsap.to(ball.position, {
    y: SECTIONS.hero.y,
    duration: 1.3,
    delay: 0.5,
    ease: 'expo.out',
    onComplete: () => {
      enableDrag();
    }
  });
}

// Drag functionality
function enableDrag() {
  if (currentSection === 'hero') {
    canvas.classList.add('drag-enabled');
  }
}

function disableDrag() {
  canvas.classList.remove('drag-enabled');
  isDragging = false;
  pointerDown = false;
}

// Handle mouse/touch inputs for ball dragging
function onPointerDown(clientX, clientY) {
  if (currentSection !== 'hero' || !ballLoaded) return;
  pointerDown = true;
  prevMouse.x = clientX;
  prevMouse.y = clientY;
  velocity.x = 0;
  velocity.y = 0;
}

function onPointerMove(clientX, clientY) {
  if (!pointerDown || currentSection !== 'hero' || !ball) return;
  isDragging = true;
  
  const deltaX = clientX - prevMouse.x;
  const deltaY = clientY - prevMouse.y;
  
  // horizontal drag rotates around Y axis, vertical drag rotates around X axis
  ball.rotation.y += deltaX * 0.006;
  ball.rotation.x += deltaY * 0.006;
  
  velocity.y = deltaX * 0.006;
  velocity.x = deltaY * 0.006;
  
  prevMouse.x = clientX;
  prevMouse.y = clientY;
}

function onPointerUp() {
  pointerDown = false;
}

window.addEventListener('mousedown', (e) => onPointerDown(e.clientX, e.clientY));
window.addEventListener('mousemove', (e) => onPointerMove(e.clientX, e.clientY));
window.addEventListener('mouseup', onPointerUp);

window.addEventListener('touchstart', (e) => {
  if (e.touches.length > 0) {
    onPointerDown(e.touches[0].clientX, e.touches[0].clientY);
  }
});
window.addEventListener('touchmove', (e) => {
  if (e.touches.length > 0) {
    onPointerMove(e.touches[0].clientX, e.touches[0].clientY);
  }
});
window.addEventListener('touchend', onPointerUp);

// Cubic easeInOut helper
function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// Update ball position and scale on scroll
function updateBallPosition() {
  if (!ball || !ballLoaded || isDragging) return;
  
  let x = SECTIONS.hero.x;
  let y = SECTIONS.hero.y;
  let z = SECTIONS.hero.z;
  let scale = SECTIONS.hero.scale;
  
  if (progressHeroToStats > 0 && progressStatsToHow === 0) {
    const t = progressHeroToStats;
    const easedT = easeInOutCubic(t);
    x = THREE.MathUtils.lerp(SECTIONS.hero.x, SECTIONS.stats.x, easedT);
    y = THREE.MathUtils.lerp(SECTIONS.hero.y, SECTIONS.stats.y, easedT);
    z = THREE.MathUtils.lerp(SECTIONS.hero.z, SECTIONS.stats.z, easedT);
    scale = THREE.MathUtils.lerp(SECTIONS.hero.scale, SECTIONS.stats.scale, easedT);
  } else if (progressStatsToHow > 0 && progressHowToFooter === 0) {
    const t = progressStatsToHow;
    const easedT = easeInOutCubic(t);
    x = THREE.MathUtils.lerp(SECTIONS.stats.x, SECTIONS.how.x, easedT);
    y = THREE.MathUtils.lerp(SECTIONS.stats.y, SECTIONS.how.y, easedT);
    z = THREE.MathUtils.lerp(SECTIONS.stats.z, SECTIONS.how.z, easedT);
    scale = THREE.MathUtils.lerp(SECTIONS.stats.scale, SECTIONS.how.scale, easedT);
  } else if (progressHowToFooter > 0) {
    const t = progressHowToFooter;
    const easedT = easeInOutCubic(t);
    x = THREE.MathUtils.lerp(SECTIONS.how.x, SECTIONS.footer.x, easedT);
    y = THREE.MathUtils.lerp(SECTIONS.how.y, SECTIONS.footer.y, easedT);
    z = THREE.MathUtils.lerp(SECTIONS.how.z, SECTIONS.footer.z, easedT);
    scale = THREE.MathUtils.lerp(SECTIONS.how.scale, SECTIONS.footer.scale, easedT);
  }
  
  // Depth offset based on negative Y coordinates
  const depthOffset = y < 0 ? y * 0.45 : 0;
  
  ball.position.set(x, y, z + depthOffset);
  ball.scale.setScalar(baseScale * scale);
}

// ScrollTrigger Setup
function setupScrollBall() {
  // Hero to Stats
  ScrollTrigger.create({
    trigger: '#stats-section',
    start: 'top bottom',
    end: 'top top',
    scrub: 2,
    onUpdate: (self) => {
      progressHeroToStats = self.progress;
      updateBallPosition();
    },
    onEnter: () => {
      currentSection = 'stats';
      disableDrag();
    },
    onLeaveBack: () => {
      currentSection = 'hero';
      enableDrag();
    }
  });

  // Stats to How
  ScrollTrigger.create({
    trigger: '#how-section',
    start: 'top bottom',
    end: 'top top',
    scrub: 2,
    onUpdate: (self) => {
      progressStatsToHow = self.progress;
      updateBallPosition();
    },
    onEnter: () => {
      currentSection = 'how';
      disableDrag();
    },
    onLeaveBack: () => {
      currentSection = 'stats';
      disableDrag();
    }
  });

  // How to Footer
  ScrollTrigger.create({
    trigger: '#site-footer',
    start: 'top bottom',
    end: 'top top',
    scrub: 2,
    onUpdate: (self) => {
      progressHowToFooter = self.progress;
      updateBallPosition();
    },
    onEnter: () => {
      currentSection = 'footer';
      disableDrag();
    },
    onLeaveBack: () => {
      currentSection = 'how';
      disableDrag();
    }
  });
}

// GSAP Entrance Timeline for UI Elements
const tl = gsap.timeline({ delay: 0.15 });

// Pre-set states to avoid flashing layout shifts
gsap.set('.nav-logo', { opacity: 0, y: -8 });
gsap.set('.nav-links', { opacity: 0, y: -8 });
gsap.set('.profile-btn', { opacity: 0, y: -8 });
gsap.set('#ph-badge', { opacity: 0, y: -8 });
gsap.set('#event-card', { opacity: 0, x: -40 });
gsap.set('#hero-text', { opacity: 0, x: 40 });
gsap.set('#nav-arrow', { opacity: 0 });
gsap.set('#sig-wrap', { opacity: 0, y: 10 });

tl.to('.nav-logo', { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.1)
  .to('.nav-links', { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.15)
  .to('.profile-btn', { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.2)
  .to('#ph-badge', { opacity: 1, y: 0, duration: 0.7, ease: 'expo.out' }, 0.4)
  .to('#event-card', { opacity: 1, x: 0, duration: 1.1, ease: 'expo.out' }, 0.55)
  .to('#hero-text', { opacity: 1, x: 0, duration: 1.1, ease: 'expo.out' }, 0.65)
  .to('#nav-arrow', { opacity: 1, duration: 0.5, ease: 'power2.out' }, 1.1)
  .to('#sig-wrap', { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 1.2)
  .to('.sp1', { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut' }, 1.2)
  .to('.sp2', { strokeDashoffset: 0, duration: 1.0, ease: 'power2.inOut' }, 1.8)
  .to('.sp3', { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, 2.0);

// Section Scroll triggered animations
ScrollTrigger.create({
  trigger: '#stats-section',
  start: 'top 75%',
  onEnter: () => {
    gsap.to('.stat-card', {
      opacity: 1,
      y: 0,
      stagger: 0.1,
      duration: 0.8,
      ease: 'expo.out',
      delay: 0.1
    });
  }
});

ScrollTrigger.create({
  trigger: '#how-section',
  start: 'top 70%',
  onEnter: () => {
    gsap.to('.step-item', {
      opacity: 1,
      x: 0,
      stagger: 0.15,
      duration: 0.9,
      ease: 'expo.out',
      delay: 0.1
    });
  }
});

// Event Card GSAP Hover
const eventCardEl = document.getElementById('event-card');
if (eventCardEl) {
  eventCardEl.addEventListener('mouseenter', () => {
    gsap.to(eventCardEl, {
      scale: 1.035,
      y: -6,
      duration: 0.55,
      ease: 'power3.out',
      overwrite: 'auto'
    });
  });
  eventCardEl.addEventListener('mouseleave', () => {
    gsap.to(eventCardEl, {
      scale: 1.0,
      y: 0,
      duration: 0.55,
      ease: 'power3.out',
      overwrite: 'auto'
    });
  });
}

// Nav Arrow Action (scrolls to stats section)
const navArrow = document.getElementById('nav-arrow');
if (navArrow) {
  navArrow.addEventListener('click', () => {
    document.getElementById('stats-section').scrollIntoView({ behavior: 'smooth' });
  });
}

// Navbar scrolled styling class toggler
window.addEventListener('scroll', () => {
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    if (window.scrollY > 80) {
      navbar.classList.add('scrolled');
    } else {
      navbar.classList.remove('scrolled');
    }
  }
});

// Window resizing handler
window.addEventListener('resize', () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  updateBallPosition();
});

// Rendering Loop
function animate() {
  requestAnimationFrame(animate);
  
  if (ball && ballLoaded) {
    if (isDragging) {
      if (!pointerDown) {
        // Spin decelerates on drag end
        ball.rotation.x += velocity.x;
        ball.rotation.y += velocity.y;
        velocity.x *= 0.94;
        velocity.y *= 0.94;
        
        if (Math.abs(velocity.x) + Math.abs(velocity.y) < 0.0001) {
          isDragging = false;
          // derive new autoVel direction from final velocity direction
          const speed = Math.hypot(velocity.x, velocity.y);
          if (speed > 0.00001) {
            const angle = Math.atan2(velocity.y, velocity.x);
            autoVel.x = Math.cos(angle) * BASE_SPEED;
            autoVel.y = Math.sin(angle) * BASE_SPEED;
          }
        }
      }
    } else {
      // Normal slowly controlled auto-spin
      ball.rotation.x += autoVel.x;
      ball.rotation.y += autoVel.y;
    }
  }
  
  renderer.render(scene, camera);
}

// On Window Load
window.addEventListener('load', () => {
  setupScrollBall();
  ScrollTrigger.refresh();
});

// Start loop
animate();
